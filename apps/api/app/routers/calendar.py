import calendar as cal
from datetime import date, timedelta
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Query
from sqlalchemy import func
from sqlmodel import col, select

from app.auth import CurrentUser
from app.db import SessionDep
from app.models import Expense, Food, FoodLog
from app.routers.profile import get_or_create_profile
from app.schemas import CalendarDay, CalendarMonth
from app.services.protein import daily_target_g

router = APIRouter(prefix="/v1/calendar", tags=["calendar"])

ONE_DP = Decimal("0.1")
TWO_DP = Decimal("0.01")


@router.get("", response_model=CalendarMonth)
async def calendar_month(
    session: SessionDep,
    user: CurrentUser,
    year: Annotated[int, Query(ge=2000, le=2100)],
    month: Annotated[int, Query(ge=1, le=12)],
):
    """Protein and spending for every day of a month, in two grouped queries."""
    profile = await get_or_create_profile(session, user)
    days_in_month = cal.monthrange(year, month)[1]
    start = date(year, month, 1)
    end = start + timedelta(days=days_in_month)

    protein_rows = (
        await session.exec(
            select(
                FoodLog.logged_on,
                func.sum(Food.protein_per_100g * FoodLog.quantity_g / 100),
                func.count(),
            )
            .join(Food, col(FoodLog.food_id) == Food.id)
            .where(
                FoodLog.user_id == user.id,
                FoodLog.logged_on >= start,
                FoodLog.logged_on < end,
            )
            .group_by(FoodLog.logged_on)
        )
    ).all()
    protein = {d: (Decimal(total).quantize(ONE_DP), n) for d, total, n in protein_rows}

    spend_rows = (
        await session.exec(
            select(Expense.spent_on, func.sum(Expense.amount), func.count())
            .where(Expense.user_id == user.id, Expense.spent_on >= start, Expense.spent_on < end)
            .group_by(Expense.spent_on)
        )
    ).all()
    spend = {d: (Decimal(total).quantize(TWO_DP), n) for d, total, n in spend_rows}

    days = []
    for offset in range(days_in_month):
        day = start + timedelta(days=offset)
        protein_g, logs = protein.get(day, (None, 0))
        spent, count = spend.get(day, (None, 0))
        days.append(
            CalendarDay(
                date=day,
                protein_g=protein_g,
                protein_logs=logs,
                spent=spent,
                expense_count=count,
            )
        )

    target = (
        daily_target_g(Decimal(profile.weight_kg), profile.protein_goal)
        if profile.weight_kg is not None
        else None
    )
    return CalendarMonth(year=year, month=month, protein_target_g=target, days=days)
