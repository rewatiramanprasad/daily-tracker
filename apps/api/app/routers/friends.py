"""Friends you split expenses with: what each owes, statements, and marking shares paid."""

import uuid
from datetime import date
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, Response, status
from sqlalchemy import func
from sqlmodel import col, select

from app.auth import CurrentUser
from app.db import SessionDep
from app.models import Category, Expense, ExpenseSplit, Friend, utcnow
from app.schemas import FriendOut, FriendStatement, FriendSummary, PaidIn, StatementItem

router = APIRouter(prefix="/v1", tags=["friends"])

ZERO = Decimal("0.00")
FromDate = Annotated[date, Query(alias="from")]
ToDate = Annotated[date, Query(alias="to")]


async def _owned_friend(session: SessionDep, user_id: uuid.UUID, friend_id: uuid.UUID) -> Friend:
    friend = await session.get(Friend, friend_id)
    if not friend or friend.user_id != user_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Friend not found")
    return friend


@router.get("/friends", response_model=list[FriendSummary])
async def list_friends(session: SessionDep, user: CurrentUser):
    """Everyone the user has split with, A–Z, with what each still owes.
    The web app offers these names when typing, so they stay consistent."""
    friends = (
        await session.exec(select(Friend).where(Friend.user_id == user.id).order_by(Friend.name))
    ).all()
    owed = dict(
        (
            await session.exec(
                select(ExpenseSplit.friend_id, func.sum(ExpenseSplit.amount))
                .join(Friend, col(ExpenseSplit.friend_id) == Friend.id)
                .where(Friend.user_id == user.id, col(ExpenseSplit.paid_at).is_(None))
                .group_by(ExpenseSplit.friend_id)
            )
        ).all()
    )
    return [
        FriendSummary(id=f.id, name=f.name, owes=Decimal(owed.get(f.id, 0)).quantize(ZERO))
        for f in friends
    ]


async def _statement(
    session: SessionDep, user_id: uuid.UUID, friend: Friend, start: date, end: date
) -> FriendStatement:
    rows = (
        await session.exec(
            select(ExpenseSplit, Expense)
            .join(Expense, col(ExpenseSplit.expense_id) == Expense.id)
            .where(
                ExpenseSplit.friend_id == friend.id,
                Expense.user_id == user_id,
                Expense.spent_on >= start,
                Expense.spent_on <= end,
            )
            .order_by(Expense.spent_on, Expense.created_at)
        )
    ).all()
    categories = {
        c.id: c
        for c in (await session.exec(select(Category).where(Category.user_id == user_id))).all()
    }

    def label(category_id: uuid.UUID) -> str:
        cat = categories[category_id]
        parent = categories.get(cat.parent_id) if cat.parent_id else None
        return f"{parent.name} › {cat.name}" if parent else cat.name

    items = [
        StatementItem(
            split_id=split.id,
            expense_id=expense.id,
            spent_on=expense.spent_on,
            category=label(expense.category_id),
            note=expense.note,
            total=expense.amount,
            share=split.amount,
            paid=split.paid_at is not None,
        )
        for split, expense in rows
    ]
    return FriendStatement(
        friend=FriendOut(id=friend.id, name=friend.name),
        items=items,
        total_share=sum((i.share for i in items if not i.paid), ZERO),
        total_paid=sum((i.share for i in items if i.paid), ZERO),
    )


@router.get("/friends/{friend_id}/statement", response_model=FriendStatement)
async def statement(
    friend_id: uuid.UUID, session: SessionDep, user: CurrentUser, start: FromDate, end: ToDate
):
    """This friend's shares between `from` and `to` (inclusive), oldest first."""
    friend = await _owned_friend(session, user.id, friend_id)
    return await _statement(session, user.id, friend, start, end)


@router.post("/friends/{friend_id}/settle", response_model=FriendStatement)
async def settle_up(
    friend_id: uuid.UUID, session: SessionDep, user: CurrentUser, start: FromDate, end: ToDate
):
    """Mark every unpaid share in the period as paid ("they paid me back")."""
    friend = await _owned_friend(session, user.id, friend_id)
    unpaid = (
        await session.exec(
            select(ExpenseSplit)
            .join(Expense, col(ExpenseSplit.expense_id) == Expense.id)
            .where(
                ExpenseSplit.friend_id == friend.id,
                Expense.user_id == user.id,
                Expense.spent_on >= start,
                Expense.spent_on <= end,
                col(ExpenseSplit.paid_at).is_(None),
            )
        )
    ).all()
    now = utcnow()
    for split in unpaid:
        split.paid_at = now
    await session.commit()
    return await _statement(session, user.id, friend, start, end)


@router.put("/splits/{split_id}/paid", status_code=status.HTTP_204_NO_CONTENT)
async def set_paid(split_id: uuid.UUID, body: PaidIn, session: SessionDep, user: CurrentUser):
    """Mark one share paid, or undo it."""
    row = (
        await session.exec(
            select(ExpenseSplit, Expense)
            .join(Expense, col(ExpenseSplit.expense_id) == Expense.id)
            .where(ExpenseSplit.id == split_id, Expense.user_id == user.id)
        )
    ).first()
    if not row:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Share not found")
    split, _ = row
    if body.paid and split.paid_at is None:
        split.paid_at = utcnow()
    elif not body.paid:
        split.paid_at = None
    await session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
