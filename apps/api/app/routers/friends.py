"""Friends you split expenses with: what each owes, statements, and marking shares paid."""

import hashlib
import logging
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
from app.models import (
    Category,
    Expense,
    ExpenseSplit,
    Friend,
    FriendInvite,
    Profile,
    PushSubscription,
    utcnow,
)
from app.push import SenderDep
from app.routers.profile import get_or_create_profile
from app.schemas import (
    AcceptIn,
    Claim,
    ClaimIn,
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
log = logging.getLogger(__name__)

ZERO = Decimal("0.00")
INVITE_DAYS = 14
ALL_TIME = (date(2000, 1, 1), date(2100, 1, 1))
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
    # Friends who said "I've paid" for shares on your expenses.
    claimed = set(
        (
            await session.exec(
                select(ExpenseSplit.friend_id)
                .join(Friend, col(ExpenseSplit.friend_id) == Friend.id)
                .where(
                    Friend.user_id == user_id,
                    col(ExpenseSplit.paid_at).is_(None),
                    col(ExpenseSplit.claimed_at).is_not(None),
                )
            )
        ).all()
    )
    return [
        FriendSummary(
            id=f.id,
            name=f.name,
            owes=Decimal(owed.get(f.id, 0)).quantize(ZERO),
            i_owe=i_owe.get(f.linked_user_id, ZERO) if f.linked_user_id else ZERO,
            linked=f.linked_user_id is not None,
            claim_pending=f.id in claimed,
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
            claimed=split.paid_at is None and split.claimed_at is not None,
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
        claim=await _claim_for(session, user_id, friend),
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
        split.paid_at = split.claimed_at = split.claim_utr = None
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
    twin = (
        await session.exec(
            select(Friend).where(Friend.user_id == theirs.user_id, Friend.linked_user_id == user.id)
        )
    ).first()
    if twin:
        # Two of their friends pointing at you would count every split you add twice.
        raise HTTPException(status.HTTP_409_CONFLICT, f"You're already connected as “{twin.name}”")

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
    if other:
        # An "I've paid" can't be confirmed once you're apart, so drop any that are waiting.
        they_owe, i_owe = await _between(session, user.id, mine, *ALL_TIME)
        for split in they_owe + i_owe:
            split.claimed_at = split.claim_utr = None
            session.add(split)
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


# ---------- "I've paid": the friend who owes says so, the one who was paid confirms ----------


async def _between(
    session: SessionDep, me: uuid.UUID, friend: Friend, start: date, end: date
) -> tuple[list[ExpenseSplit], list[ExpenseSplit]]:
    """Unpaid shares between you and a connected friend: (they owe you, you owe them)."""
    if not friend.linked_user_id:
        raise HTTPException(status.HTTP_409_CONFLICT, "Only for friends who joined the app")
    theirs = (
        await session.exec(
            select(Friend.id).where(
                Friend.user_id == friend.linked_user_id, Friend.linked_user_id == me
            )
        )
    ).all()
    they_owe = [s for s, _ in await _items(session, me, [friend.id], start, end) if not s.paid_at]
    i_owe = [
        s
        for s, _ in await _items(session, friend.linked_user_id, list(theirs), start, end)
        if not s.paid_at
    ]
    return they_owe, i_owe


async def _claim_for(session: SessionDep, me: uuid.UUID, friend: Friend) -> Claim | None:
    """An "I've paid" waiting between you, whatever period you're looking at."""
    if not friend.linked_user_id:
        return None
    they_owe, i_owe = await _between(session, me, friend, *ALL_TIME)
    theirs_c = sum((s.amount for s in they_owe if s.claimed_at), ZERO)
    mine_c = sum((s.amount for s in i_owe if s.claimed_at), ZERO)
    claimed = [s for s in they_owe + i_owe if s.claimed_at]
    if not claimed or theirs_c == mine_c:
        return None
    return Claim(
        amount=abs(theirs_c - mine_c),
        utr=next((s.claim_utr for s in claimed if s.claim_utr), None),
        by="them" if theirs_c > mine_c else "me",
    )


async def _notify(session: SessionDep, send, user_id: uuid.UUID, payload: dict) -> None:
    """Best effort: a push that can't be sent never blocks the payment flow."""
    subs = (
        await session.exec(select(PushSubscription).where(PushSubscription.user_id == user_id))
    ).all()
    for sub in subs:
        try:
            if not await send(sub, payload):
                await session.delete(sub)
        except Exception:  # e.g. VAPID keys not set up yet
            log.warning("push to %s failed", user_id, exc_info=True)


def _rupees(amount: Decimal) -> str:
    return f"₹{amount:,.2f}"


async def _display_name(session: SessionDep, user_id: uuid.UUID, fallback: str) -> str:
    p = await session.get(Profile, user_id)
    return (p.display_name if p else None) or fallback


@router.post("/friends/{friend_id}/claim", response_model=FriendStatement)
async def claim_paid(
    friend_id: uuid.UUID,
    body: ClaimIn,
    session: SessionDep,
    user: CurrentUser,
    send: SenderDep,
    start: FromDate,
    end: ToDate,
):
    """You paid a connected friend back (e.g. by UPI): mark what's owed between you in the
    period as waiting for them to confirm, and let them know."""
    friend = await _owned_friend(session, user.id, friend_id)
    they_owe, i_owe = await _between(session, user.id, friend, start, end)
    open_ = [s for s in they_owe + i_owe if not s.claimed_at]
    amount = sum((s.amount for s in i_owe if not s.claimed_at), ZERO) - sum(
        (s.amount for s in they_owe if not s.claimed_at), ZERO
    )
    if amount <= 0 or any(s.claimed_at for s in they_owe + i_owe):
        raise HTTPException(status.HTTP_409_CONFLICT, "Nothing to pay, or already waiting")
    now = utcnow()
    for s in open_:
        s.claimed_at, s.claim_utr = now, body.utr
        session.add(s)
    me = await _display_name(session, user.id, "Your friend")
    ref = f"UPI ref {body.utr} · " if body.utr else ""
    await _notify(
        session,
        send,
        friend.linked_user_id,
        {
            "title": f"💸 {me} says they paid you {_rupees(amount)}",
            "body": f"{ref}Tap to confirm you got it",
            "url": "/split",
            "tag": "claim",
        },
    )
    await session.commit()
    return await _statement(session, user.id, friend, start, end)


async def _open_claim(
    session: SessionDep, me: uuid.UUID, friend: Friend
) -> tuple[list[ExpenseSplit], Decimal]:
    """Claimed shares between you and this friend, when they're the one who claimed."""
    they_owe, i_owe = await _between(session, me, friend, *ALL_TIME)
    claimed = [s for s in they_owe + i_owe if s.claimed_at]
    amount = sum((s.amount for s in they_owe if s.claimed_at), ZERO) - sum(
        (s.amount for s in i_owe if s.claimed_at), ZERO
    )
    if not claimed or amount <= 0:
        raise HTTPException(status.HTTP_409_CONFLICT, "No payment waiting for you to confirm")
    return claimed, amount


@router.post("/friends/{friend_id}/claim/confirm", response_model=FriendStatement)
async def confirm_claim(
    friend_id: uuid.UUID, session: SessionDep, user: CurrentUser, send: SenderDep
):
    """You got the money: every claimed share between you is now paid."""
    friend = await _owned_friend(session, user.id, friend_id)
    claimed, amount = await _open_claim(session, user.id, friend)
    now = utcnow()
    for s in claimed:
        s.paid_at = now
        session.add(s)
    me = await _display_name(session, user.id, "Your friend")
    await _notify(
        session,
        send,
        friend.linked_user_id,
        {
            "title": f"✅ {me} got your {_rupees(amount)}",
            "body": "All settled. Thanks for paying back!",
            "url": "/split",
            "tag": "claim",
        },
    )
    await session.commit()
    today = utcnow().date()
    return await _statement(session, user.id, friend, date(2000, 1, 1), today)


@router.post("/friends/{friend_id}/claim/reject", response_model=FriendStatement)
async def reject_claim(
    friend_id: uuid.UUID, session: SessionDep, user: CurrentUser, send: SenderDep
):
    """The money never arrived: back to owed, and the friend is told to check."""
    friend = await _owned_friend(session, user.id, friend_id)
    claimed, amount = await _open_claim(session, user.id, friend)
    for s in claimed:
        s.claimed_at = s.claim_utr = None
        session.add(s)
    me = await _display_name(session, user.id, "Your friend")
    await _notify(
        session,
        send,
        friend.linked_user_id,
        {
            "title": f"❌ {me} hasn't received your {_rupees(amount)} yet",
            "body": "Check the payment in your UPI app, then try again.",
            "url": "/split",
            "tag": "claim",
        },
    )
    await session.commit()
    today = utcnow().date()
    return await _statement(session, user.id, friend, date(2000, 1, 1), today)
