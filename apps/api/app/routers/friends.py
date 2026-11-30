"""Friends you split expenses with, and what each one owes for a day or a month."""

import uuid
from datetime import date
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, status
from sqlmodel import col, select

from app.auth import CurrentUser
from app.db import SessionDep
from app.models import Category, Expense, ExpenseSplit, Friend
from app.schemas import FriendOut, FriendStatement, StatementItem

router = APIRouter(prefix="/v1/friends", tags=["friends"])


@router.get("", response_model=list[FriendOut])
async def list_friends(session: SessionDep, user: CurrentUser):
    """Everyone the user has split with, A–Z. The web app offers these names when typing."""
    return (
        await session.exec(select(Friend).where(Friend.user_id == user.id).order_by(Friend.name))
    ).all()


@router.get("/{friend_id}/statement", response_model=FriendStatement)
async def statement(
    friend_id: uuid.UUID,
    session: SessionDep,
    user: CurrentUser,
    start: Annotated[date, Query(alias="from")],
    end: Annotated[date, Query(alias="to")],
):
    """What this friend owes for expenses between `from` and `to` (inclusive), oldest first."""
    friend = await session.get(Friend, friend_id)
    if not friend or friend.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Friend not found")

    rows = (
        await session.exec(
            select(ExpenseSplit, Expense)
            .join(Expense, col(ExpenseSplit.expense_id) == Expense.id)
            .where(
                ExpenseSplit.friend_id == friend_id,
                Expense.user_id == user.id,
                Expense.spent_on >= start,
                Expense.spent_on <= end,
            )
            .order_by(Expense.spent_on, Expense.created_at)
        )
    ).all()
    categories = {
        c.id: c
        for c in (await session.exec(select(Category).where(Category.user_id == user.id))).all()
    }

    def label(category_id: uuid.UUID) -> str:
        cat = categories[category_id]
        parent = categories.get(cat.parent_id) if cat.parent_id else None
        return f"{parent.name} › {cat.name}" if parent else cat.name

    items = [
        StatementItem(
            expense_id=expense.id,
            spent_on=expense.spent_on,
            category=label(expense.category_id),
            note=expense.note,
            total=expense.amount,
            share=split.amount,
        )
        for split, expense in rows
    ]
    return FriendStatement(
        friend=FriendOut(id=friend.id, name=friend.name),
        items=items,
        total_share=sum((i.share for i in items), Decimal("0.00")),
    )
