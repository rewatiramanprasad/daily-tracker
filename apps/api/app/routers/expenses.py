import uuid
from collections import defaultdict
from datetime import date
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, Response, status
from sqlalchemy import extract, func
from sqlmodel import select

from app.auth import CurrentUser
from app.db import SessionDep
from app.models import Category, Expense
from app.routers.categories import get_owned_category
from app.schemas import (
    CategoryTotal,
    ExpenseCreate,
    ExpenseOut,
    MonthlySummary,
    MonthTotal,
    SubcategoryTotal,
    YearlySummary,
)

router = APIRouter(prefix="/v1/expenses", tags=["expenses"])

ZERO = Decimal("0.00")


@router.post("", response_model=ExpenseOut, status_code=status.HTTP_201_CREATED)
async def create_expense(body: ExpenseCreate, session: SessionDep, user: CurrentUser):
    await get_owned_category(session, user.id, body.category_id)
    expense = Expense(user_id=user.id, **body.model_dump())
    session.add(expense)
    await session.commit()
    await session.refresh(expense)
    return expense


@router.get("", response_model=list[ExpenseOut])
async def list_expenses(
    session: SessionDep,
    user: CurrentUser,
    start: Annotated[date, Query(alias="from")],
    end: Annotated[date, Query(alias="to")],
):
    """Expenses between `from` and `to` (both inclusive), newest first."""
    rows = await session.exec(
        select(Expense)
        .where(Expense.user_id == user.id, Expense.spent_on >= start, Expense.spent_on <= end)
        .order_by(Expense.spent_on.desc(), Expense.created_at.desc())
    )
    return rows.all()


@router.delete("/{expense_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_expense(expense_id: uuid.UUID, session: SessionDep, user: CurrentUser):
    expense = await session.get(Expense, expense_id)
    if not expense or expense.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Expense not found")
    await session.delete(expense)
    await session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


async def _totals_by_category(
    session: SessionDep, user_id: uuid.UUID, start: date, end: date
) -> list[CategoryTotal]:
    """Totals in [start, end), rolled up as top-level category → subcategory."""
    sums = (
        await session.exec(
            select(Expense.category_id, func.sum(Expense.amount))
            .where(Expense.user_id == user_id, Expense.spent_on >= start, Expense.spent_on < end)
            .group_by(Expense.category_id)
        )
    ).all()
    if not sums:
        return []
    categories = {
        c.id: c
        for c in (await session.exec(select(Category).where(Category.user_id == user_id))).all()
    }

    top_totals: dict[uuid.UUID, Decimal] = defaultdict(lambda: ZERO)
    subs: dict[uuid.UUID, list[SubcategoryTotal]] = defaultdict(list)
    for category_id, amount in sums:
        amount = Decimal(amount).quantize(ZERO)
        cat = categories[category_id]
        top_id = cat.parent_id or cat.id
        top_totals[top_id] += amount
        if cat.parent_id:
            subs[top_id].append(SubcategoryTotal(category_id=cat.id, name=cat.name, total=amount))

    result = [
        CategoryTotal(
            category_id=top_id,
            name=categories[top_id].name,
            total=total,
            subcategories=sorted(subs[top_id], key=lambda s: s.total, reverse=True),
        )
        for top_id, total in top_totals.items()
    ]
    return sorted(result, key=lambda c: c.total, reverse=True)


@router.get("/summary/monthly", response_model=MonthlySummary)
async def monthly_summary(
    session: SessionDep,
    user: CurrentUser,
    year: Annotated[int, Query(ge=2000, le=2100)],
    month: Annotated[int, Query(ge=1, le=12)],
):
    start = date(year, month, 1)
    end = date(year + 1, 1, 1) if month == 12 else date(year, month + 1, 1)
    by_category = await _totals_by_category(session, user.id, start, end)
    total = sum((c.total for c in by_category), ZERO)
    return MonthlySummary(year=year, month=month, total=total, by_category=by_category)


@router.get("/summary/yearly", response_model=YearlySummary)
async def yearly_summary(
    session: SessionDep,
    user: CurrentUser,
    year: Annotated[int, Query(ge=2000, le=2100)],
):
    start, end = date(year, 1, 1), date(year + 1, 1, 1)
    month_col = extract("month", Expense.spent_on)
    month_rows = (
        await session.exec(
            select(month_col, func.sum(Expense.amount))
            .where(Expense.user_id == user.id, Expense.spent_on >= start, Expense.spent_on < end)
            .group_by(month_col)
        )
    ).all()
    per_month = {int(m): Decimal(t).quantize(ZERO) for m, t in month_rows}
    by_month = [MonthTotal(month=m, total=per_month.get(m, ZERO)) for m in range(1, 13)]
    by_category = await _totals_by_category(session, user.id, start, end)
    total = sum((m.total for m in by_month), ZERO)
    return YearlySummary(year=year, total=total, by_month=by_month, by_category=by_category)
