import math
import uuid
from datetime import date
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, Response, status
from sqlmodel import col, select

from app.auth import CurrentUser
from app.db import SessionDep
from app.models import Budget, Category
from app.routers.categories import get_owned_category
from app.routers.expenses import _totals_by_category
from app.routers.profile import get_or_create_profile
from app.schemas import BudgetIn, BudgetOut, BudgetStatus

router = APIRouter(prefix="/v1/budgets", tags=["budgets"])

NEAR_LIMIT = Decimal("0.8")
ZERO = Decimal("0.00")


def classify(spent: Decimal, limit: Decimal) -> tuple[int, str]:
    percent = min(100, math.floor(spent / limit * 100))
    if spent > limit:
        return percent, "over"
    if spent >= limit * NEAR_LIMIT:
        return percent, "near"
    return percent, "ok"


async def _budgets_with_names(session: SessionDep, user_id: uuid.UUID):
    return (
        await session.exec(
            select(Budget, Category)
            .join(Category, col(Budget.category_id) == Category.id)
            .where(Budget.user_id == user_id)
            .order_by(Category.name)
        )
    ).all()


@router.get("", response_model=list[BudgetOut])
async def list_budgets(session: SessionDep, user: CurrentUser):
    return [
        BudgetOut(category_id=c.id, name=c.name, amount=b.amount)
        for b, c in await _budgets_with_names(session, user.id)
    ]


@router.put("/{category_id}", response_model=BudgetOut)
async def set_budget(
    category_id: uuid.UUID, body: BudgetIn, session: SessionDep, user: CurrentUser
):
    """Set the monthly limit for a top-level category (creates or updates)."""
    await get_or_create_profile(session, user)
    category = await get_owned_category(session, user.id, category_id)
    if category.parent_id is not None:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT, "Budgets are set on top-level categories"
        )
    budget = (
        await session.exec(
            select(Budget).where(Budget.user_id == user.id, Budget.category_id == category_id)
        )
    ).first()
    if budget:
        budget.amount = body.amount
    else:
        session.add(Budget(user_id=user.id, category_id=category_id, amount=body.amount))
    await session.commit()
    return BudgetOut(category_id=category.id, name=category.name, amount=body.amount)


@router.delete("/{category_id}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_budget(category_id: uuid.UUID, session: SessionDep, user: CurrentUser):
    budget = (
        await session.exec(
            select(Budget).where(Budget.user_id == user.id, Budget.category_id == category_id)
        )
    ).first()
    if budget:
        await session.delete(budget)
        await session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/status", response_model=list[BudgetStatus])
async def budget_status(
    session: SessionDep,
    user: CurrentUser,
    year: Annotated[int, Query(ge=2000, le=2100)],
    month: Annotated[int, Query(ge=1, le=12)],
):
    """Spending against each budget for a month, the most used first."""
    budgets = await _budgets_with_names(session, user.id)
    if not budgets:
        return []
    start = date(year, month, 1)
    end = date(year + 1, 1, 1) if month == 12 else date(year, month + 1, 1)
    spent_by_top = {
        c.category_id: c.total for c in await _totals_by_category(session, user.id, start, end)
    }
    result = []
    for budget, category in budgets:
        limit = Decimal(budget.amount).quantize(ZERO)
        spent = spent_by_top.get(category.id, ZERO)
        percent, state = classify(spent, limit)
        result.append(
            BudgetStatus(
                category_id=category.id,
                name=category.name,
                limit=limit,
                spent=spent,
                remaining=limit - spent,
                percent=percent,
                status=state,
            )
        )
    return sorted(result, key=lambda b: b.spent / b.limit, reverse=True)
