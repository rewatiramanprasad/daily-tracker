from typing import Annotated

from fastapi import APIRouter, Query
from sqlmodel import col, select

from app.auth import CurrentUser
from app.db import SessionDep
from app.models import DietType, Food
from app.schemas import FoodOut
from app.services.protein import ALLOWED_DIETS

router = APIRouter(prefix="/v1", tags=["protein"])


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
