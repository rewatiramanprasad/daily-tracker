import uuid
from collections import defaultdict
from datetime import date
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, Response, status
from sqlalchemy import delete, extract, func
from sqlmodel import col, select

from app.auth import CurrentUser
from app.db import SessionDep
from app.models import Category, Expense, ExpenseSplit, Friend
from app.routers.categories import get_owned_category
from app.schemas import (
    CategoryTotal,
    ExpenseCreate,
    ExpenseOut,
    MonthlySummary,
    MonthTotal,
    SplitOut,
    SubcategoryTotal,
    YearlySummary,
)

router = APIRouter(prefix="/v1/expenses", tags=["expenses"])

ZERO = Decimal("0.00")


async def friend_by_name(session: SessionDep, user_id: uuid.UUID, name: str) -> Friend:
    """The friend with this name in any letter case, created on first use."""
    friend = (
        await session.exec(
            select(Friend).where(
                Friend.user_id == user_id, func.lower(Friend.name) == name.casefold()
            )
        )
    ).first()
    if not friend:
        friend = Friend(user_id=user_id, name=name)
        session.add(friend)
        await session.flush()
    return friend


async def _with_splits(session: SessionDep, expenses: list[Expense]) -> list[ExpenseOut]:
    rows = (
        await session.exec(
            select(ExpenseSplit, Friend)
            .join(Friend, col(ExpenseSplit.friend_id) == Friend.id)
            .where(col(ExpenseSplit.expense_id).in_([e.id for e in expenses]))
            .order_by(Friend.name)
        )
    ).all()
    splits: dict[uuid.UUID, list[SplitOut]] = defaultdict(list)
    for split, friend in rows:
        splits[split.expense_id].append(
            SplitOut(
                friend_id=friend.id,
                friend_name=friend.name,
                amount=split.amount,
                paid=split.paid_at is not None,
            )
        )
    return [
        ExpenseOut.model_validate(e, from_attributes=True).model_copy(
            update={"splits": splits[e.id]}
        )
        for e in expenses
    ]


@router.post("", response_model=ExpenseOut, status_code=status.HTTP_201_CREATED)
async def create_expense(body: ExpenseCreate, session: SessionDep, user: CurrentUser):
    """Add an expense. `splits` records what friends owe you for it."""
    await get_owned_category(session, user.id, body.category_id)
    expense = Expense(user_id=user.id, **body.model_dump(exclude={"splits"}))
    session.add(expense)
    await session.flush()
    for split in body.splits:
        friend = await friend_by_name(session, user.id, split.friend_name)
        session.add(ExpenseSplit(expense_id=expense.id, friend_id=friend.id, amount=split.amount))
    await session.commit()
    await session.refresh(expense)
    return (await _with_splits(session, [expense]))[0]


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
    return await _with_splits(session, list(rows.all()))


@router.delete("/{expense_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_expense(expense_id: uuid.UUID, session: SessionDep, user: CurrentUser):
    expense = await session.get(Expense, expense_id)
    if not expense or expense.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Expense not found")
    # Postgres cascades this too; done here so every database behaves the same.
    await session.exec(delete(ExpenseSplit).where(col(ExpenseSplit.expense_id) == expense_id))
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
