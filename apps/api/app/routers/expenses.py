import uuid
from datetime import date
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, Response, status
from sqlmodel import select

from app.auth import CurrentUser
from app.db import SessionDep
from app.models import Expense
from app.routers.categories import get_owned_category
from app.schemas import (
    ExpenseCreate,
    ExpenseOut,
)

router = APIRouter(prefix="/v1/expenses", tags=["expenses"])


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
