import uuid

from fastapi import APIRouter, HTTPException, status
from sqlmodel import select

from app.auth import CurrentUser
from app.db import SessionDep
from app.models import Category
from app.routers.profile import get_or_create_profile
from app.schemas import CategoryCreate, CategoryOut

router = APIRouter(prefix="/v1/categories", tags=["categories"])


async def get_owned_category(session: SessionDep, user_id: uuid.UUID, category_id: uuid.UUID):
    category = await session.get(Category, category_id)
    if not category or category.user_id != user_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Category not found")
    return category


@router.get("", response_model=list[CategoryOut])
async def list_categories(session: SessionDep, user: CurrentUser):
    await get_or_create_profile(session, user)
    rows = (
        await session.exec(
            select(Category).where(Category.user_id == user.id).order_by(Category.name)
        )
    ).all()
    tops = [r for r in rows if r.parent_id is None]
    return [
        CategoryOut(
            id=t.id,
            name=t.name,
            icon=t.icon,
            children=[
                CategoryOut(id=c.id, name=c.name, icon=c.icon) for c in rows if c.parent_id == t.id
            ],
        )
        for t in tops
    ]


@router.post("", response_model=CategoryOut, status_code=status.HTTP_201_CREATED)
async def create_category(body: CategoryCreate, session: SessionDep, user: CurrentUser):
    await get_or_create_profile(session, user)
    if body.parent_id:
        parent = await get_owned_category(session, user.id, body.parent_id)
        if parent.parent_id is not None:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Only two levels allowed")
    # Checked in code because Postgres UNIQUE treats NULL parent_ids as distinct.
    duplicate = await session.exec(
        select(Category.id).where(
            Category.user_id == user.id,
            Category.parent_id == body.parent_id,
            Category.name == body.name,
        )
    )
    if duplicate.first():
        raise HTTPException(status.HTTP_409_CONFLICT, "Category already exists")
    category = Category(user_id=user.id, **body.model_dump())
    session.add(category)
    await session.commit()
    await session.refresh(category)
    return CategoryOut(id=category.id, name=category.name, icon=category.icon)
