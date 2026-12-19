"""Import payments from a GPay / bank export as expenses, remembering each payee's category.

The file itself is read in the browser; only the payments the user picks are sent here.
"""

import uuid

from fastapi import APIRouter, status
from sqlmodel import col, select

from app.auth import CurrentUser
from app.db import SessionDep
from app.models import Category, Expense, ExpenseSplit, PayeeMemory, utcnow
from app.routers.categories import get_owned_category
from app.routers.expenses import friend_by_name
from app.schemas import ImportIn, ImportOut, SuggestIn, Suggestion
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


@router.post("/suggest", response_model=list[Suggestion])
async def suggest(body: SuggestIn, session: SessionDep, user: CurrentUser):
    """For each payment: the category (and note) to start with, and whether it's already imported.
    What you chose for this payee before wins; otherwise a guess for well-known names."""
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
