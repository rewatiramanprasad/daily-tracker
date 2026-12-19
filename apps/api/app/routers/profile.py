from fastapi import APIRouter
from sqlalchemy.exc import IntegrityError

from app.auth import AuthUser, CurrentUser
from app.db import SessionDep
from app.models import Category, Profile
from app.schemas import ProfileOut, ProfileUpdate
from app.seed import DEFAULT_CATEGORIES

router = APIRouter(prefix="/v1/me", tags=["profile"])


async def get_or_create_profile(session: SessionDep, user: AuthUser) -> Profile:
    profile = await session.get(Profile, user.id)
    if profile:
        return profile
    profile = Profile(id=user.id, email=user.email)
    try:
        session.add(profile)
        await session.flush()
        for parent_name, children in DEFAULT_CATEGORIES.items():
            parent = Category(user_id=user.id, name=parent_name)
            session.add(parent)
            await session.flush()
            session.add_all(
                Category(user_id=user.id, parent_id=parent.id, name=c) for c in children
            )
        await session.commit()
    except IntegrityError:
        # A new user's first page load sends several requests at once. Another one
        # created the profile (and its categories) first, so use that one.
        await session.rollback()
        existing = await session.get(Profile, user.id)
        if existing is None:
            raise
        return existing
    await session.refresh(profile)
    return profile


@router.get("", response_model=ProfileOut)
async def read_me(session: SessionDep, user: CurrentUser):
    """First call after sign-up creates the profile and default categories."""
    return await get_or_create_profile(session, user)


@router.patch("", response_model=ProfileOut)
async def update_me(body: ProfileUpdate, session: SessionDep, user: CurrentUser):
    profile = await get_or_create_profile(session, user)
    for field, value in body.model_dump(exclude_unset=True).items():
        setattr(profile, field, value)
    await session.commit()
    await session.refresh(profile)
    return profile
