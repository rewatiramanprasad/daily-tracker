"""Web Push: subscribe a device, test it, and the hourly reminder run."""

import secrets
from datetime import date
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Response, status
from sqlalchemy import delete, func, or_
from sqlmodel import col, select

from app.auth import CurrentUser
from app.config import Settings, get_settings
from app.db import SessionDep
from app.models import Food, FoodLog, Habit, HabitLog, Profile, PushSubscription
from app.push import SenderDep
from app.routers.profile import get_or_create_profile
from app.schemas import (
    PushEndpoint,
    PushKeyOut,
    PushSubscriptionIn,
    PushTestOut,
    ReminderRunOut,
)
from app.services.protein import daily_target_g, protein_in
from app.services.reminders import Day, due, now_ist

router = APIRouter(tags=["push"])
SettingsDep = Annotated[Settings, Depends(get_settings)]


@router.get("/v1/push/key", response_model=PushKeyOut)
async def public_key(settings: SettingsDep):
    """The VAPID public key the browser needs to subscribe."""
    return PushKeyOut(public_key=settings.vapid_public_key or None)


@router.post("/v1/push/subscriptions", status_code=status.HTTP_201_CREATED)
async def subscribe(body: PushSubscriptionIn, session: SessionDep, user: CurrentUser):
    await get_or_create_profile(session, user)
    existing = (
        await session.exec(
            select(PushSubscription).where(PushSubscription.endpoint == body.endpoint)
        )
    ).first()
    sub = existing or PushSubscription(
        user_id=user.id, endpoint=body.endpoint, p256dh=body.keys.p256dh, auth=body.keys.auth
    )
    # A phone belongs to whoever signed in on it last.
    sub.user_id, sub.p256dh, sub.auth = user.id, body.keys.p256dh, body.keys.auth
    session.add(sub)
    await session.commit()
    return {"ok": True}


@router.delete("/v1/push/subscriptions", status_code=status.HTTP_204_NO_CONTENT)
async def unsubscribe(body: PushEndpoint, session: SessionDep, user: CurrentUser):
    await session.exec(
        delete(PushSubscription).where(
            col(PushSubscription.endpoint) == body.endpoint,
            col(PushSubscription.user_id) == user.id,
        )
    )
    await session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


async def _send_all(session: SessionDep, send, subs: list[PushSubscription], payload: dict):
    sent = removed = 0
    for sub in subs:
        if await send(sub, payload):
            sent += 1
        else:
            await session.delete(sub)
            removed += 1
    return sent, removed


@router.post("/v1/push/test", response_model=PushTestOut)
async def test_push(session: SessionDep, user: CurrentUser, send: SenderDep):
    subs = list(
        (
            await session.exec(select(PushSubscription).where(PushSubscription.user_id == user.id))
        ).all()
    )
    payload = {
        "title": "🔔 Reminders are on",
        "body": "This is how Daily Tracker will nudge you.",
        "url": "/today",
        "tag": "test",
    }
    sent, _ = await _send_all(session, send, subs, payload)
    await session.commit()
    return PushTestOut(sent=sent)


async def _day_for(session: SessionDep, profile: Profile, on: date) -> Day:
    water_habit = (
        await session.exec(
            select(Habit).where(Habit.user_id == profile.id, func.lower(Habit.name) == "water")
        )
    ).first()
    water = None
    if water_habit:
        log = (
            await session.exec(
                select(HabitLog).where(HabitLog.habit_id == water_habit.id, HabitLog.day == on)
            )
        ).first()
        water = (log.count if log else 0, water_habit.target)

    protein = None
    if profile.weight_kg is not None:
        rows = (
            await session.exec(
                select(FoodLog, Food)
                .join(Food, col(FoodLog.food_id) == Food.id)
                .where(FoodLog.user_id == profile.id, FoodLog.logged_on == on)
            )
        ).all()
        eaten = sum((protein_in(food, entry.quantity_g) for entry, food in rows), Decimal(0))
        protein = (eaten, daily_target_g(Decimal(profile.weight_kg), profile.protein_goal))

    return Day(profile.remind_water, profile.remind_meals, water, protein)


@router.post("/v1/reminders/run", response_model=ReminderRunOut)
async def run_reminders(
    session: SessionDep,
    settings: SettingsDep,
    send: SenderDep,
    x_cron_secret: Annotated[str, Header()] = "",
    hour: Annotated[int | None, Query(ge=0, le=23)] = None,
    on: Annotated[date | None, Query(alias="date")] = None,
):
    """Called hourly by the scheduler: sends every reminder that is due now (India time)."""
    if not settings.cron_secret or not secrets.compare_digest(x_cron_secret, settings.cron_secret):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Bad cron secret")
    now = now_ist()
    hour = now.hour if hour is None else hour
    on = on or now.date()

    profiles = (
        await session.exec(
            select(Profile)
            .where(or_(col(Profile.remind_water), col(Profile.remind_meals)))
            .where(col(Profile.id).in_(select(PushSubscription.user_id)))
        )
    ).all()
    users = sent = removed = 0
    for profile in profiles:
        notes = due(hour, await _day_for(session, profile, on))
        if not notes:
            continue
        users += 1
        subs = list(
            (
                await session.exec(
                    select(PushSubscription).where(PushSubscription.user_id == profile.id)
                )
            ).all()
        )
        for n in notes:
            s, r = await _send_all(
                session, send, subs, {"title": n.title, "body": n.body, "url": n.url, "tag": n.tag}
            )
            sent += s
            removed += r
            subs = [x for x in subs if x not in session.deleted]
    await session.commit()
    return ReminderRunOut(users=users, sent=sent, removed=removed)
