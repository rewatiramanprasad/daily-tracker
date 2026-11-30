"""Daily habits: water, walks, gym… Each day has a count; reaching the target keeps the streak."""

import uuid
from datetime import date
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, Response, status
from sqlalchemy import delete, func
from sqlmodel import col, select

from app.auth import CurrentUser
from app.db import SessionDep
from app.models import Habit, HabitLog
from app.routers.profile import get_or_create_profile
from app.schemas import HabitCountIn, HabitDay, HabitIn, HabitOut, HabitUpdate
from app.services.streaks import streaks

router = APIRouter(prefix="/v1/habits", tags=["habits"])


async def _owned(session: SessionDep, user_id: uuid.UUID, habit_id: uuid.UUID) -> Habit:
    habit = await session.get(Habit, habit_id)
    if not habit or habit.user_id != user_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Habit not found")
    return habit


async def _name_taken(
    session: SessionDep, user_id: uuid.UUID, name: str, except_id: uuid.UUID | None = None
) -> bool:
    stmt = select(Habit.id).where(Habit.user_id == user_id, func.lower(Habit.name) == name.lower())
    if except_id:
        stmt = stmt.where(Habit.id != except_id)
    return (await session.exec(stmt)).first() is not None


async def _days(session: SessionDep, habits: list[Habit], on: date) -> list[HabitDay]:
    """Each habit on `on`: its count, whether the target is met, and streaks."""
    logs = (
        await session.exec(
            select(HabitLog).where(col(HabitLog.habit_id).in_([h.id for h in habits]))
        )
    ).all()
    counts: dict[uuid.UUID, dict[date, int]] = {h.id: {} for h in habits}
    for log in logs:
        counts[log.habit_id][log.day] = log.count

    result = []
    for h in habits:
        done_days = {d for d, c in counts[h.id].items() if c >= h.target}
        current, best = streaks(done_days, on)
        count = counts[h.id].get(on, 0)
        result.append(
            HabitDay(
                **HabitOut.model_validate(h, from_attributes=True).model_dump(),
                date=on,
                count=count,
                done=count >= h.target,
                streak=current,
                best_streak=best,
            )
        )
    return result


@router.get("", response_model=list[HabitDay])
async def list_habits(
    session: SessionDep, user: CurrentUser, on: Annotated[date, Query(alias="date")]
):
    """All habits for one day (the user's local date), in the order they were added."""
    habits = (
        await session.exec(
            select(Habit).where(Habit.user_id == user.id).order_by(col(Habit.created_at))
        )
    ).all()
    return await _days(session, list(habits), on)


@router.post("", response_model=HabitOut, status_code=status.HTTP_201_CREATED)
async def create_habit(body: HabitIn, session: SessionDep, user: CurrentUser):
    await get_or_create_profile(session, user)
    if await _name_taken(session, user.id, body.name):
        raise HTTPException(status.HTTP_409_CONFLICT, "You already have a habit with this name")
    habit = Habit(user_id=user.id, **body.model_dump())
    session.add(habit)
    await session.commit()
    await session.refresh(habit)
    return habit


@router.patch("/{habit_id}", response_model=HabitOut)
async def update_habit(
    habit_id: uuid.UUID, body: HabitUpdate, session: SessionDep, user: CurrentUser
):
    habit = await _owned(session, user.id, habit_id)
    changes = body.model_dump(exclude_unset=True)
    if "name" in changes:
        changes["name"] = " ".join(changes["name"].split())
        if await _name_taken(session, user.id, changes["name"], except_id=habit.id):
            raise HTTPException(status.HTTP_409_CONFLICT, "You already have a habit with this name")
    for field, value in changes.items():
        setattr(habit, field, value)
    await session.commit()
    await session.refresh(habit)
    return habit


@router.delete("/{habit_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_habit(habit_id: uuid.UUID, session: SessionDep, user: CurrentUser):
    habit = await _owned(session, user.id, habit_id)
    # Postgres cascades this too; done here so every database behaves the same.
    await session.exec(delete(HabitLog).where(col(HabitLog.habit_id) == habit.id))
    await session.delete(habit)
    await session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.put("/{habit_id}/days/{on}", response_model=HabitDay)
async def set_count(
    habit_id: uuid.UUID, on: date, body: HabitCountIn, session: SessionDep, user: CurrentUser
):
    """Set how much was done that day (e.g. 5 glasses). 0 clears the day."""
    habit = await _owned(session, user.id, habit_id)
    log = (
        await session.exec(
            select(HabitLog).where(HabitLog.habit_id == habit.id, HabitLog.day == on)
        )
    ).first()
    if body.count == 0:
        if log:
            await session.delete(log)
    elif log:
        log.count = body.count
    else:
        session.add(HabitLog(habit_id=habit.id, day=on, count=body.count))
    await session.commit()
    return (await _days(session, [habit], on))[0]
