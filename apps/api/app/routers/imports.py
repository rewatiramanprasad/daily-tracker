"""Import payments from a GPay / bank export as expenses, remembering each payee's category.

The file itself is read in the browser; only the payments the user picks are sent here.
"""

import re
import uuid
from datetime import date
from decimal import Decimal

from fastapi import APIRouter, status
from sqlmodel import col, select

from app.auth import CurrentUser
from app.db import SessionDep
from app.models import Category, Expense, ExpenseSplit, Friend, PayeeMemory, Profile, utcnow
from app.routers.categories import get_owned_category
from app.routers.expenses import friend_by_name
from app.schemas import (
    ImportIn,
    ImportOut,
    PossibleDuplicate,
    ReceivedIn,
    ReceivedMatch,
    SuggestIn,
    Suggestion,
)
from app.services.payees import keyword_category, payee_key

router = APIRouter(prefix="/v1/imports", tags=["imports"])


async def _imported_refs(session: SessionDep, user_id: uuid.UUID, refs: list[str]) -> set[str]:
    rows = await session.exec(
        select(Expense.import_ref).where(
            Expense.user_id == user_id, col(Expense.import_ref).in_(refs)
        )
    )
    return {r for r in rows.all() if r}


async def _guesses(session: SessionDep, user_id: uuid.UUID) -> dict[tuple[str, str], uuid.UUID]:
    """(top name, sub name) -> the user's own category id, matched case-insensitively."""
    cats = (await session.exec(select(Category).where(Category.user_id == user_id))).all()
    by_id = {c.id: c for c in cats}
    out: dict[tuple[str, str], uuid.UUID] = {}
    for c in cats:
        if c.parent_id and (parent := by_id.get(c.parent_id)):
            out[(parent.name.casefold(), c.name.casefold())] = c.id
    return out


async def _duplicates(
    session: SessionDep, user_id: uuid.UUID, items: list, imported: set[str]
) -> dict[str, PossibleDuplicate]:
    """ref -> an existing expense that is probably the same payment: same day and amount, and
    either added by hand (no payee) or imported from another file with the same payee.
    Each expense is used for at most one payment."""
    wanted = [i for i in items if i.amount and i.spent_on and i.ref not in imported]
    if not wanted:
        return {}
    days = {i.spent_on for i in wanted}
    existing = list(
        (
            await session.exec(
                select(Expense)
                .where(Expense.user_id == user_id, col(Expense.spent_on).in_(days))
                .order_by(Expense.created_at)
            )
        ).all()
    )
    if not existing:
        return {}
    cats = (await session.exec(select(Category).where(Category.user_id == user_id))).all()
    by_id = {c.id: c for c in cats}

    def label(category_id: uuid.UUID) -> str:
        c = by_id[category_id]
        parent = by_id.get(c.parent_id) if c.parent_id else None
        return f"{parent.name} › {c.name}" if parent else c.name

    used: set[uuid.UUID] = set()
    out: dict[str, PossibleDuplicate] = {}
    for i in wanted:
        key = payee_key(i.payee)
        for e in existing:
            if e.id in used or e.spent_on != i.spent_on or e.amount != i.amount:
                continue
            if e.payee is not None and payee_key(e.payee) != key:
                continue
            used.add(e.id)
            out[i.ref] = PossibleDuplicate(
                expense_id=e.id, category=label(e.category_id), note=e.note, payee=e.payee
            )
            break
    return out


@router.post("/suggest", response_model=list[Suggestion])
async def suggest(body: SuggestIn, session: SessionDep, user: CurrentUser):
    """For each payment: the category (and note) to start with, whether it's already imported,
    and whether it looks like an expense you added another way. What you chose for this payee
    before wins; otherwise a guess for well-known names."""
    keys = {payee_key(i.payee) for i in body.items}
    memory = {
        m.payee_key: m
        for m in (
            await session.exec(
                select(PayeeMemory).where(
                    PayeeMemory.user_id == user.id, col(PayeeMemory.payee_key).in_(keys)
                )
            )
        ).all()
    }
    imported = await _imported_refs(session, user.id, [i.ref for i in body.items])
    guesses = await _guesses(session, user.id)
    duplicates = await _duplicates(session, user.id, body.items, imported)

    out = []
    for i in body.items:
        remembered = memory.get(payee_key(i.payee))
        guess = keyword_category(i.payee)
        guessed_id = guesses.get((guess[0].casefold(), guess[1].casefold())) if guess else None
        if remembered:
            category_id, note, source = remembered.category_id, remembered.note, "remembered"
        elif guessed_id:
            category_id, note, source = guessed_id, None, "guess"
        else:
            category_id, note, source = None, None, None
        out.append(
            Suggestion(
                ref=i.ref,
                category_id=category_id,
                note=note,
                source=source,
                imported=i.ref in imported,
                duplicate=duplicates.get(i.ref),
            )
        )
    return out


@router.post("", response_model=ImportOut, status_code=status.HTTP_201_CREATED)
async def import_payments(body: ImportIn, session: SessionDep, user: CurrentUser):
    """Add the picked payments as expenses (skipping ones already imported) and remember
    each payee's category and note for next time. All or nothing."""
    for category_id in {i.category_id for i in body.items}:
        await get_owned_category(session, user.id, category_id)

    seen = await _imported_refs(session, user.id, [i.ref for i in body.items])
    memory = {
        m.payee_key: m
        for m in (
            await session.exec(select(PayeeMemory).where(PayeeMemory.user_id == user.id))
        ).all()
    }
    created = skipped = 0
    for i in body.items:
        if i.ref in seen:
            skipped += 1
            continue
        seen.add(i.ref)
        expense = Expense(
            user_id=user.id,
            import_ref=i.ref,
            **i.model_dump(exclude={"splits", "ref"}),
        )
        session.add(expense)
        await session.flush()
        for split in i.splits:
            friend = await friend_by_name(session, user.id, split.friend_name)
            session.add(
                ExpenseSplit(expense_id=expense.id, friend_id=friend.id, amount=split.amount)
            )
        created += 1

        key = payee_key(i.payee)
        if not key:
            continue
        m = memory.get(key)
        if not m:
            m = memory[key] = PayeeMemory(user_id=user.id, payee_key=key, category_id=i.category_id)
            session.add(m)
        m.category_id, m.note, m.updated_at = i.category_id, i.note, utcnow()
    await session.commit()
    return ImportOut(created=created, skipped=skipped)


# ---------- money received: match it to friends paying you back ----------

ZERO = Decimal("0.00")


def _words(name: str) -> set[str]:
    return set(re.findall(r"[a-z0-9]+", name.casefold()))


def _same_person(payer: str, names: list[str]) -> bool:
    """ "ADARSH RAJ" is "Adarsh": every word of one name appears in the other."""
    p = _words(payer)
    return bool(p) and any((w := _words(n)) and (w <= p or p <= w) for n in names)


@router.post("/received", response_model=list[ReceivedMatch])
async def match_received(body: ReceivedIn, session: SessionDep, user: CurrentUser):
    """For money received in an export: which friend it pays back, when the payer's name and
    the amount match an "I've paid" claim, or exactly what they owed up to that day.
    Each friend is matched at most once."""
    friends = (await session.exec(select(Friend).where(Friend.user_id == user.id))).all()
    if not friends:
        return []
    shares = (
        await session.exec(
            select(ExpenseSplit, Expense.spent_on)
            .join(Expense, col(ExpenseSplit.expense_id) == Expense.id)
            .where(
                Expense.user_id == user.id,
                col(ExpenseSplit.friend_id).in_([f.id for f in friends]),
                col(ExpenseSplit.paid_at).is_(None),
            )
        )
    ).all()
    linked_names = {
        p.id: p.display_name
        for p in (
            await session.exec(
                select(Profile).where(
                    col(Profile.id).in_([f.linked_user_id for f in friends if f.linked_user_id])
                )
            )
        ).all()
        if p.display_name
    }

    def owed_up_to(friend_id: uuid.UUID, day: date, claimed: bool) -> Decimal:
        return sum(
            (
                s.amount
                for s, spent_on in shares
                if s.friend_id == friend_id
                and spent_on <= day
                and (s.claimed_at is not None) == claimed
            ),
            ZERO,
        )

    # For connected friends, a claim is for the net amount: minus what you owe them.
    linked = {f.id: f.linked_user_id for f in friends if f.linked_user_id}
    i_owe_claimed: dict[uuid.UUID, list[tuple[Decimal, date]]] = {}
    if linked:
        rows = (
            await session.exec(
                select(ExpenseSplit.amount, Expense.spent_on, Friend.user_id)
                .join(Expense, col(ExpenseSplit.expense_id) == Expense.id)
                .join(Friend, col(ExpenseSplit.friend_id) == Friend.id)
                .where(
                    Friend.linked_user_id == user.id,
                    col(Friend.user_id).in_(list(linked.values())),
                    col(Expense.user_id) == col(Friend.user_id),
                    col(ExpenseSplit.paid_at).is_(None),
                    col(ExpenseSplit.claimed_at).is_not(None),
                )
            )
        ).all()
        for amount, spent_on, other in rows:
            i_owe_claimed.setdefault(other, []).append((amount, spent_on))

    def i_owe_up_to(friend_id: uuid.UUID, day: date) -> Decimal:
        other = linked.get(friend_id)
        return sum((a for a, d in i_owe_claimed.get(other, []) if d <= day), ZERO)

    matched: set[uuid.UUID] = set()
    out: list[ReceivedMatch] = []
    for item in body.items:
        for f in friends:
            names = [f.name] + (
                [linked_names[f.linked_user_id]] if f.linked_user_id in linked_names else []
            )
            if f.id in matched or not _same_person(item.payer, names):
                continue
            claimed = owed_up_to(f.id, item.date, claimed=True) - i_owe_up_to(f.id, item.date)
            owed = owed_up_to(f.id, item.date, claimed=True) + owed_up_to(
                f.id, item.date, claimed=False
            )
            kind = (
                "claim"
                if claimed > 0 and item.amount == claimed
                else "owed"
                if owed and item.amount == owed
                else None
            )
            if kind:
                matched.add(f.id)
                out.append(
                    ReceivedMatch(
                        ref=item.ref,
                        friend_id=f.id,
                        friend_name=f.name,
                        amount=item.amount,
                        kind=kind,
                        up_to=item.date,
                    )
                )
                break
    return out
