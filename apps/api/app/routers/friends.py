"""Friends you split expenses with: what each owes, statements, and marking shares paid."""

import hashlib
import secrets
import uuid
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, Response, status
from sqlalchemy import delete, func
from sqlmodel import col, select

from app.auth import CurrentUser
from app.db import SessionDep
from app.models import Category, Expense, ExpenseSplit, Friend, FriendInvite, Profile, utcnow
from app.routers.profile import get_or_create_profile
from app.schemas import (
    AcceptIn,
    FriendOut,
    FriendStatement,
    FriendSummary,
    InviteOut,
    InvitePreview,
    PaidIn,
    PayTo,
    StatementItem,
)

router = APIRouter(prefix="/v1", tags=["friends"])

ZERO = Decimal("0.00")
INVITE_DAYS = 14
FromDate = Annotated[date, Query(alias="from")]
ToDate = Annotated[date, Query(alias="to")]


async def _owned_friend(session: SessionDep, user_id: uuid.UUID, friend_id: uuid.UUID) -> Friend:
    friend = await session.get(Friend, friend_id)
    if not friend or friend.user_id != user_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Friend not found")
    return friend


async def _what_i_owe(session: SessionDep, user_id: uuid.UUID) -> dict[uuid.UUID, Decimal]:
    """Unpaid shares that connected friends recorded for you, keyed by their user id."""
    rows = await session.exec(
        select(Friend.user_id, func.sum(ExpenseSplit.amount))
        .join(Friend, col(ExpenseSplit.friend_id) == Friend.id)
        .join(Expense, col(ExpenseSplit.expense_id) == Expense.id)
        .where(
            Friend.linked_user_id == user_id,
            col(Expense.user_id) == col(Friend.user_id),
            col(ExpenseSplit.paid_at).is_(None),
        )
        .group_by(Friend.user_id)
    )
    return {uid: Decimal(total).quantize(ZERO) for uid, total in rows.all()}


async def _summaries(
    session: SessionDep, user_id: uuid.UUID, friends: list[Friend]
) -> list[FriendSummary]:
    owed = dict(
        (
            await session.exec(
                select(ExpenseSplit.friend_id, func.sum(ExpenseSplit.amount))
                .join(Friend, col(ExpenseSplit.friend_id) == Friend.id)
                .where(Friend.user_id == user_id, col(ExpenseSplit.paid_at).is_(None))
                .group_by(ExpenseSplit.friend_id)
            )
        ).all()
    )
    i_owe = await _what_i_owe(session, user_id)
    return [
        FriendSummary(
            id=f.id,
            name=f.name,
            owes=Decimal(owed.get(f.id, 0)).quantize(ZERO),
            i_owe=i_owe.get(f.linked_user_id, ZERO) if f.linked_user_id else ZERO,
            linked=f.linked_user_id is not None,
        )
        for f in friends
    ]


@router.get("/friends", response_model=list[FriendSummary])
async def list_friends(session: SessionDep, user: CurrentUser):
    """Everyone the user has split with, A–Z, with what each still owes (and, for friends who
    joined, what you owe them). The web app offers these names when typing."""
    friends = (
        await session.exec(select(Friend).where(Friend.user_id == user.id).order_by(Friend.name))
    ).all()
    return await _summaries(session, user.id, list(friends))


def _labeller(categories: list[Category]):
    by_id = {c.id: c for c in categories}

    def label(category_id: uuid.UUID) -> str:
        cat = by_id[category_id]
        parent = by_id.get(cat.parent_id) if cat.parent_id else None
        return f"{parent.name} › {cat.name}" if parent else cat.name

    return label


async def _items(
    session: SessionDep, payer_id: uuid.UUID, friend_ids: list[uuid.UUID], start: date, end: date
) -> list[tuple[ExpenseSplit, Expense]]:
    """Shares on the payer's own expenses for these friend rows, oldest first."""
    if not friend_ids:
        return []
    rows = await session.exec(
        select(ExpenseSplit, Expense)
        .join(Expense, col(ExpenseSplit.expense_id) == Expense.id)
        .where(
            col(ExpenseSplit.friend_id).in_(friend_ids),
            Expense.user_id == payer_id,
            Expense.spent_on >= start,
            Expense.spent_on <= end,
        )
        .order_by(Expense.spent_on, Expense.created_at)
    )
    return list(rows.all())


async def _statement(
    session: SessionDep, user_id: uuid.UUID, friend: Friend, start: date, end: date
) -> FriendStatement:
    """What this friend owes you, and, once they've joined, what you owe them."""
    payers = [user_id, *([friend.linked_user_id] if friend.linked_user_id else [])]
    categories = (
        await session.exec(select(Category).where(col(Category.user_id).in_(payers)))
    ).all()
    label = _labeller(list(categories))

    def item(split: ExpenseSplit, expense: Expense, direction: str) -> StatementItem:
        return StatementItem(
            split_id=split.id,
            expense_id=expense.id,
            spent_on=expense.spent_on,
            category=label(expense.category_id),
            note=expense.note,
            total=expense.amount,
            share=split.amount,
            paid=split.paid_at is not None,
            direction=direction,
        )

    items = [
        item(s, e, "they_owe") for s, e in await _items(session, user_id, [friend.id], start, end)
    ]
    pay_to = None
    if friend.linked_user_id:
        # Their friend rows that point back at you (usually one).
        theirs = (
            await session.exec(
                select(Friend.id).where(
                    Friend.user_id == friend.linked_user_id, Friend.linked_user_id == user_id
                )
            )
        ).all()
        mine = await _items(session, friend.linked_user_id, list(theirs), start, end)
        items += [item(s, e, "i_owe") for s, e in mine]
        items.sort(key=lambda i: i.spent_on)
        them = await session.get(Profile, friend.linked_user_id)
        if them:
            pay_to = PayTo(
                name=them.display_name or friend.name,
                upi_id=them.upi_id,
                upi_mobile=them.upi_mobile,
            )

    def unpaid(direction: str) -> Decimal:
        return sum((i.share for i in items if i.direction == direction and not i.paid), ZERO)

    total_share, i_owe = unpaid("they_owe"), unpaid("i_owe")
    return FriendStatement(
        friend=FriendOut(id=friend.id, name=friend.name),
        items=items,
        total_share=total_share,
        total_paid=sum((i.share for i in items if i.direction == "they_owe" and i.paid), ZERO),
        i_owe=i_owe,
        net=total_share - i_owe,
        linked=friend.linked_user_id is not None,
        pay_to=pay_to,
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


# ---------- invite links: connect a friend's name to their real account ----------


def _hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def _aware(dt: datetime) -> datetime:
    # SQLite gives back naive datetimes; Postgres keeps the timezone.
    return dt if dt.tzinfo else dt.replace(tzinfo=UTC)


async def _open_invite(session: SessionDep, token: str) -> tuple[FriendInvite, Friend]:
    invite = (
        await session.exec(select(FriendInvite).where(FriendInvite.token_hash == _hash(token)))
    ).first()
    friend = await session.get(Friend, invite.friend_id) if invite else None
    if not invite or not friend or friend.linked_user_id or _aware(invite.expires_at) <= utcnow():
        raise HTTPException(status.HTTP_404_NOT_FOUND, "This invite has expired or was used")
    return invite, friend


@router.post(
    "/friends/{friend_id}/invite", response_model=InviteOut, status_code=status.HTTP_201_CREATED
)
async def create_invite(friend_id: uuid.UUID, session: SessionDep, user: CurrentUser):
    """A one-time link for this friend (valid 14 days). A new link replaces the old one."""
    friend = await _owned_friend(session, user.id, friend_id)
    if friend.linked_user_id:
        raise HTTPException(status.HTTP_409_CONFLICT, "Already connected")
    await session.exec(delete(FriendInvite).where(col(FriendInvite.friend_id) == friend.id))
    token = secrets.token_urlsafe(32)
    invite = FriendInvite(
        friend_id=friend.id,
        token_hash=_hash(token),
        expires_at=utcnow() + timedelta(days=INVITE_DAYS),
    )
    session.add(invite)
    await session.commit()
    return InviteOut(token=token, expires_at=invite.expires_at)


async def _unpaid_for(session: SessionDep, friend: Friend) -> Decimal:
    total = (
        await session.exec(
            select(func.sum(ExpenseSplit.amount))
            .join(Expense, col(ExpenseSplit.expense_id) == Expense.id)
            .where(
                ExpenseSplit.friend_id == friend.id,
                Expense.user_id == friend.user_id,
                col(ExpenseSplit.paid_at).is_(None),
            )
        )
    ).first()
    return Decimal(total or 0).quantize(ZERO)


@router.get("/invites/{token}", response_model=InvitePreview)
async def preview_invite(token: str, session: SessionDep, user: CurrentUser):
    """Who is inviting you and what you owe them, before you accept."""
    _, friend = await _open_invite(session, token)
    inviter = await session.get(Profile, friend.user_id)
    return InvitePreview(
        inviter_name=(inviter.display_name if inviter else None) or "Your friend",
        friend_name=friend.name,
        you_owe=await _unpaid_for(session, friend),
    )


async def _free_name(session: SessionDep, user_id: uuid.UUID, name: str) -> str:
    taken = {
        n.casefold()
        for n in (await session.exec(select(Friend.name).where(Friend.user_id == user_id))).all()
    }
    if name.casefold() not in taken:
        return name
    n = 2
    while f"{name} ({n})".casefold() in taken:
        n += 1
    return f"{name} ({n})"


@router.post("/invites/{token}/accept", response_model=FriendSummary)
async def accept_invite(token: str, body: AcceptIn, session: SessionDep, user: CurrentUser):
    """Connect: the inviter's friend row now points at you, and you get one pointing back
    (a friend you already track for them, or a new one with their name)."""
    invite, theirs = await _open_invite(session, token)
    if theirs.user_id == user.id:
        raise HTTPException(status.HTTP_409_CONFLICT, "This is your own invite")
    await get_or_create_profile(session, user)
    inviter = await session.get(Profile, theirs.user_id)

    if body.friend_id:
        mine = await _owned_friend(session, user.id, body.friend_id)
        if mine.linked_user_id and mine.linked_user_id != theirs.user_id:
            raise HTTPException(
                status.HTTP_409_CONFLICT, "That friend is connected to someone else"
            )
    else:
        mine = (
            await session.exec(
                select(Friend).where(
                    Friend.user_id == user.id, Friend.linked_user_id == theirs.user_id
                )
            )
        ).first()
        if not mine:
            name = ((inviter.display_name if inviter else None) or "Friend").strip()[:40]
            mine = Friend(user_id=user.id, name=await _free_name(session, user.id, name))
            session.add(mine)

    mine.linked_user_id = theirs.user_id
    theirs.linked_user_id = user.id
    session.add(theirs)
    await session.delete(invite)
    await session.commit()
    await session.refresh(mine)
    [summary] = await _summaries(session, user.id, [mine])
    return summary


@router.delete("/friends/{friend_id}/link", status_code=status.HTTP_204_NO_CONTENT)
async def disconnect(friend_id: uuid.UUID, session: SessionDep, user: CurrentUser):
    """Stop sharing splits with a connected friend. Both keep their own history."""
    mine = await _owned_friend(session, user.id, friend_id)
    other = mine.linked_user_id
    mine.linked_user_id = None
    session.add(mine)
    if other:
        for row in (
            await session.exec(
                select(Friend).where(Friend.user_id == other, Friend.linked_user_id == user.id)
            )
        ).all():
            row.linked_user_id = None
            session.add(row)
    await session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
