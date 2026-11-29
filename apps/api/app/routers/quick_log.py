from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, Response, status
from sqlalchemy import func
from sqlmodel import col, select

from app.auth import CurrentUser
from app.db import SessionDep
from app.models import FavoriteFood, Food, FoodLog
from app.routers.profile import get_or_create_profile
from app.schemas import FavoriteIn, FavoriteOut, FoodOut, RecentFood

router = APIRouter(prefix="/v1", tags=["quick log"])

RECENT_SCAN = 200  # how many latest logs to look through for distinct foods


@router.get("/foods/recent", response_model=list[RecentFood])
async def recent_foods(
    session: SessionDep,
    user: CurrentUser,
    limit: Annotated[int, Query(ge=1, le=20)] = 8,
):
    """Foods the user logged lately, newest first, each once, with the last amount used."""
    rows = (
        await session.exec(
            select(FoodLog, Food)
            .join(Food, col(FoodLog.food_id) == Food.id)
            .where(FoodLog.user_id == user.id)
            .order_by(col(FoodLog.logged_on).desc(), col(FoodLog.created_at).desc())
            .limit(RECENT_SCAN)
        )
    ).all()
    latest: dict[int, tuple[FoodLog, Food]] = {}
    for entry, food in rows:
        latest.setdefault(food.id, (entry, food))
        if len(latest) == limit:
            break
    if not latest:
        return []

    counts = dict(
        (
            await session.exec(
                select(FoodLog.food_id, func.count())
                .where(FoodLog.user_id == user.id, col(FoodLog.food_id).in_(list(latest)))
                .group_by(FoodLog.food_id)
            )
        ).all()
    )
    return [
        RecentFood(
            food=FoodOut.model_validate(food, from_attributes=True),
            quantity_g=entry.quantity_g,
            times_logged=counts[food.id],
        )
        for entry, food in latest.values()
    ]


@router.get("/favorites", response_model=list[FavoriteOut])
async def list_favorites(session: SessionDep, user: CurrentUser):
    rows = (
        await session.exec(
            select(FavoriteFood, Food)
            .join(Food, col(FavoriteFood.food_id) == Food.id)
            .where(FavoriteFood.user_id == user.id)
            .order_by(Food.name)
        )
    ).all()
    return [
        FavoriteOut(
            food=FoodOut.model_validate(food, from_attributes=True), quantity_g=f.quantity_g
        )
        for f, food in rows
    ]


@router.put("/favorites/{food_id}", response_model=FavoriteOut)
async def save_favorite(food_id: int, body: FavoriteIn, session: SessionDep, user: CurrentUser):
    """Add a favourite, or update its usual amount. Safe to call repeatedly."""
    await get_or_create_profile(session, user)
    food = await session.get(Food, food_id)
    if not food:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Food not found")
    fav = (
        await session.exec(
            select(FavoriteFood).where(
                FavoriteFood.user_id == user.id, FavoriteFood.food_id == food_id
            )
        )
    ).first()
    if fav:
        fav.quantity_g = body.quantity_g
    else:
        fav = FavoriteFood(user_id=user.id, food_id=food_id, quantity_g=body.quantity_g)
        session.add(fav)
    await session.commit()
    return FavoriteOut(
        food=FoodOut.model_validate(food, from_attributes=True), quantity_g=body.quantity_g
    )


@router.delete("/favorites/{food_id}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_favorite(food_id: int, session: SessionDep, user: CurrentUser):
    fav = (
        await session.exec(
            select(FavoriteFood).where(
                FavoriteFood.user_id == user.id, FavoriteFood.food_id == food_id
            )
        )
    ).first()
    if fav:
        await session.delete(fav)
        await session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
