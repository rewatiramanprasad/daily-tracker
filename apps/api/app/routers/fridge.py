"""Foods the user has at home. Shown first when logging and preferred in suggestions."""

from fastapi import APIRouter, HTTPException, Response, status
from sqlmodel import col, select

from app.auth import CurrentUser
from app.db import SessionDep
from app.models import Food, FridgeItem
from app.routers.profile import get_or_create_profile
from app.schemas import FoodOut

router = APIRouter(prefix="/v1/fridge", tags=["fridge"])


async def _item(session: SessionDep, user_id, food_id: int) -> FridgeItem | None:
    return (
        await session.exec(
            select(FridgeItem).where(FridgeItem.user_id == user_id, FridgeItem.food_id == food_id)
        )
    ).first()


@router.get("", response_model=list[FoodOut])
async def list_fridge(session: SessionDep, user: CurrentUser):
    return (
        await session.exec(
            select(Food)
            .join(FridgeItem, col(FridgeItem.food_id) == Food.id)
            .where(FridgeItem.user_id == user.id)
            .order_by(Food.name)
        )
    ).all()


@router.put("/{food_id}", response_model=FoodOut)
async def add_to_fridge(food_id: int, session: SessionDep, user: CurrentUser):
    """Idempotent: adding a food that's already there changes nothing."""
    await get_or_create_profile(session, user)
    food = await session.get(Food, food_id)
    if not food:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Food not found")
    if not await _item(session, user.id, food_id):
        session.add(FridgeItem(user_id=user.id, food_id=food_id))
        await session.commit()
    return food


@router.delete("/{food_id}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_from_fridge(food_id: int, session: SessionDep, user: CurrentUser):
    item = await _item(session, user.id, food_id)
    if item:
        await session.delete(item)
        await session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
