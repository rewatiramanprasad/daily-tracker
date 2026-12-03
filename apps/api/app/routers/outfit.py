"""What colour to wear today, from the weekday and the user's zodiac sign."""

from dataclasses import asdict
from datetime import date
from typing import Annotated

from fastapi import APIRouter, Query

from app.auth import CurrentUser
from app.db import SessionDep
from app.routers.profile import get_or_create_profile
from app.schemas import OutfitOut
from app.services.outfit import ZodiacSign, outfit_for

router = APIRouter(prefix="/v1/outfit", tags=["outfit"])


@router.get("", response_model=OutfitOut)
async def outfit_of_the_day(
    session: SessionDep, user: CurrentUser, on: Annotated[date, Query(alias="date")]
):
    profile = await get_or_create_profile(session, user)
    sign = ZodiacSign(profile.zodiac_sign) if profile.zodiac_sign else None
    return OutfitOut(date=on, sign=sign, **asdict(outfit_for(sign, on)))
