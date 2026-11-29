import uuid
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, Response, status
from sqlmodel import col, select

from app.auth import CurrentUser
from app.db import SessionDep
from app.models import DietType, Food, FoodLog
from app.routers.profile import get_or_create_profile
from app.schemas import FoodLogCreate, FoodLogOut, FoodOut
from app.services.protein import ALLOWED_DIETS, protein_in

router = APIRouter(prefix="/v1", tags=["protein"])

ONE_DP = Decimal("0.1")


def _log_out(entry: FoodLog, food: Food) -> FoodLogOut:
    return FoodLogOut(
        id=entry.id,
        food_id=entry.food_id,
        quantity_g=entry.quantity_g,
        meal=entry.meal,
        logged_on=entry.logged_on,
        food_name=food.name,
        protein_g=protein_in(food, entry.quantity_g).quantize(ONE_DP),
    )


@router.get("/foods", response_model=list[FoodOut])
async def list_foods(
    session: SessionDep,
    _user: CurrentUser,
    diet: DietType | None = None,
    q: Annotated[str | None, Query(max_length=50)] = None,
):
    """Food catalogue. `diet` returns everything that diet may eat (veg → veg + vegan)."""
    stmt = select(Food).order_by(Food.name)
    if diet:
        stmt = stmt.where(col(Food.diet_type).in_([d.value for d in ALLOWED_DIETS[diet]]))
    if q:
        stmt = stmt.where(col(Food.name).ilike(f"%{q}%"))
    return (await session.exec(stmt)).all()


@router.post("/food-logs", response_model=FoodLogOut, status_code=status.HTTP_201_CREATED)
async def create_food_log(body: FoodLogCreate, session: SessionDep, user: CurrentUser):
    await get_or_create_profile(session, user)
    food = await session.get(Food, body.food_id)
    if not food:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Food not found")
    entry = FoodLog(user_id=user.id, **body.model_dump())
    session.add(entry)
    await session.commit()
    await session.refresh(entry)
    return _log_out(entry, food)


@router.delete("/food-logs/{log_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_food_log(log_id: uuid.UUID, session: SessionDep, user: CurrentUser):
    entry = await session.get(FoodLog, log_id)
    if not entry or entry.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Log not found")
    await session.delete(entry)
    await session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
