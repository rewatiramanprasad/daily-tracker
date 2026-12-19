"""Importing GPay / bank payments: category suggestions, payee memory and no duplicates."""

from decimal import Decimal

import pytest


@pytest.fixture
def cat(categories):
    def get(top: str, sub: str | None = None) -> str:
        return categories[top]["children"][sub]["id"] if sub else categories[top]["id"]

    return get


def item(ref, payee, category_id, amount="100", spent_on="2026-12-10", **extra):
    return {
        "ref": ref,
        "payee": payee,
        "category_id": category_id,
        "amount": amount,
        "spent_on": spent_on,
        **extra,
    }


async def suggest(client, *payees, refs=None):
    refs = refs or [f"r{i}" for i in range(len(payees))]
    res = await client.post(
        "/v1/imports/suggest",
        json={"items": [{"ref": r, "payee": p} for r, p in zip(refs, payees, strict=True)]},
    )
    assert res.status_code == 200, res.text
    return res.json()


async def do_import(client, *items):
    res = await client.post("/v1/imports", json={"items": list(items)})
    assert res.status_code == 201, res.text
    return res.json()


# ---------- suggestions ----------


async def test_well_known_payees_are_guessed(client, cat):
    [swiggy, unknown] = await suggest(client, "SWIGGY", "Ramesh Kumar")
    assert swiggy == {
        "ref": "r0",
        "category_id": cat("Food", "Snacks"),
        "note": None,
        "source": "guess",
        "imported": False,
        "duplicate": None,
    }
    assert unknown["category_id"] is None
    assert unknown["source"] is None


async def test_remembers_the_category_and_note_you_chose_for_a_payee(client, cat):
    await do_import(client, item("t1", "Sharma Kirana", cat("Food", "Groceries"), note="atta, dal"))
    [s] = await suggest(client, "SHARMA KIRANA.")
    assert s["category_id"] == cat("Food", "Groceries")
    assert s["note"] == "atta, dal"
    assert s["source"] == "remembered"


async def test_your_choice_beats_the_guess_and_the_latest_choice_wins(client, cat):
    await do_import(client, item("t1", "Swiggy", cat("Food", "Dinner")))
    assert (await suggest(client, "Swiggy"))[0]["category_id"] == cat("Food", "Dinner")
    await do_import(client, item("t2", "Swiggy", cat("Food", "Lunch")))
    assert (await suggest(client, "Swiggy"))[0]["category_id"] == cat("Food", "Lunch")


async def test_marks_payments_already_imported(client, cat):
    await do_import(client, item("t1", "Rapido", cat("Travel", "Cab / Auto")))
    [old, new] = await suggest(client, "Rapido", "Rapido", refs=["t1", "t2"])
    assert old["imported"] is True
    assert new["imported"] is False


async def test_memory_is_private_to_each_user(client, client_b, cat):
    await do_import(client, item("t1", "Sharma Kirana", cat("Food", "Groceries")))
    res = await client_b.post(
        "/v1/imports/suggest", json={"items": [{"ref": "t1", "payee": "Sharma Kirana"}]}
    )
    assert res.json()[0]["category_id"] is None
    assert res.json()[0]["imported"] is False


# ---------- importing ----------


async def test_import_creates_expenses_with_payee_note_and_splits(client, cat):
    out = await do_import(
        client,
        item(
            "t1",
            "Barbeque Nation",
            cat("Food", "Dinner"),
            amount="1200",
            note="Birthday dinner",
            splits=[{"friend_name": "Adarsh", "amount": "600"}],
        ),
        item("t2", "Rapido", cat("Travel", "Cab / Auto"), amount="85", spent_on="2026-12-11"),
    )
    assert out == {"created": 2, "skipped": 0}
    expenses = (await client.get("/v1/expenses?from=2026-12-01&to=2026-12-31")).json()
    rapido, dinner = expenses  # newest first
    assert dinner["payee"] == "Barbeque Nation"
    assert dinner["note"] == "Birthday dinner"
    assert dinner["payment_mode"] == "upi"
    assert [(s["friend_name"], Decimal(s["amount"])) for s in dinner["splits"]] == [
        ("Adarsh", Decimal("600"))
    ]
    assert rapido["payee"] == "Rapido"
    friends = (await client.get("/v1/friends")).json()
    assert [(f["name"], Decimal(f["owes"])) for f in friends] == [("Adarsh", Decimal("600"))]


async def test_importing_the_same_file_twice_skips_duplicates(client, cat):
    first = item("t1", "Rapido", cat("Travel", "Cab / Auto"))
    await do_import(client, first)
    out = await do_import(client, first, item("t2", "Rapido", cat("Travel", "Cab / Auto")))
    assert out == {"created": 1, "skipped": 1}
    expenses = (await client.get("/v1/expenses?from=2026-12-01&to=2026-12-31")).json()
    assert len(expenses) == 2


async def test_the_same_ref_twice_in_one_upload_is_imported_once(client, cat):
    a = item("t1", "Rapido", cat("Travel", "Cab / Auto"))
    assert await do_import(client, a, a) == {"created": 1, "skipped": 1}


async def test_another_user_can_import_the_same_ref(client, client_b, cat):
    await do_import(client, item("t1", "Rapido", cat("Travel", "Cab / Auto")))
    b_cats = {c["name"]: c for c in (await client_b.get("/v1/categories")).json()}
    res = await client_b.post(
        "/v1/imports", json={"items": [item("t1", "Rapido", b_cats["Travel"]["id"])]}
    )
    assert res.json() == {"created": 1, "skipped": 0}


async def test_cannot_import_into_someone_elses_category(client, client_b, cat):
    res = await client_b.post(
        "/v1/imports", json={"items": [item("t1", "Rapido", cat("Travel", "Cab / Auto"))]}
    )
    assert res.status_code == 404
    assert (await client.get("/v1/expenses?from=2026-12-01&to=2026-12-31")).json() == []


async def test_validates_items(client, cat):
    ok = item("t1", "Rapido", cat("Travel"))
    for bad in (
        {**ok, "ref": ""},
        {**ok, "payee": ""},
        {**ok, "amount": "0"},
        {**ok, "ref": "x" * 65},
        {**ok, "splits": [{"friend_name": "A", "amount": "500"}]},  # more than the amount
    ):
        res = await client.post("/v1/imports", json={"items": [bad]})
        assert res.status_code == 422, bad
    res = await client.post("/v1/imports", json={"items": [ok] * 301})
    assert res.status_code == 422


async def test_deleting_an_imported_expense_lets_you_import_it_again(client, cat):
    await do_import(client, item("t1", "Rapido", cat("Travel", "Cab / Auto")))
    [e] = (await client.get("/v1/expenses?from=2026-12-01&to=2026-12-31")).json()
    await client.delete(f"/v1/expenses/{e['id']}")
    assert (await suggest(client, "Rapido", refs=["t1"]))[0]["imported"] is False


async def test_expenses_added_by_hand_have_no_payee(client, cat):
    res = await client.post(
        "/v1/expenses",
        json={"category_id": cat("Travel"), "amount": "60", "spent_on": "2026-12-10"},
    )
    assert res.json()["payee"] is None


# ---------- possible duplicates of expenses added another way ----------


async def suggest_full(client, *items):
    res = await client.post("/v1/imports/suggest", json={"items": list(items)})
    assert res.status_code == 200, res.text
    return res.json()


def pay(ref, payee, amount="60.00", spent_on="2026-12-12"):
    return {"ref": ref, "payee": payee, "amount": amount, "spent_on": spent_on}


async def test_flags_a_payment_you_already_added_by_hand(client, cat):
    res = await client.post(
        "/v1/expenses",
        json={
            "category_id": cat("Travel", "Metro"),
            "amount": "60",
            "spent_on": "2026-12-12",
            "note": "office",
        },
    )
    manual = res.json()
    [dup, other_day, other_amount] = await suggest_full(
        client,
        pay("t1", "DMRC"),
        pay("t2", "DMRC", spent_on="2026-12-13"),
        pay("t3", "DMRC", amount="61.00"),
    )
    assert dup["duplicate"] == {
        "expense_id": manual["id"],
        "category": "Travel › Metro",
        "note": "office",
        "payee": None,
    }
    assert other_day["duplicate"] is None
    assert other_amount["duplicate"] is None


async def test_each_expense_flags_only_one_payment(client, cat):
    await client.post(
        "/v1/expenses",
        json={"category_id": cat("Travel", "Metro"), "amount": "60", "spent_on": "2026-12-12"},
    )
    a, b = await suggest_full(client, pay("t1", "DMRC"), pay("t2", "DMRC"))
    assert a["duplicate"] is not None
    assert b["duplicate"] is None  # two ₹60 rides, one already added


async def test_flags_the_same_payment_imported_from_another_file_type(client, cat):
    await do_import(
        client, item("html-1", "DMRC", cat("Travel", "Metro"), amount="60", spent_on="2026-12-12")
    )
    [same, someone_else] = await suggest_full(
        client, pay("pdf-1", "DMRC"), pay("pdf-2", "Kallu Singh")
    )
    assert same["duplicate"]["payee"] == "DMRC"
    assert someone_else["duplicate"] is None  # same day and amount, different payee


async def test_an_already_imported_payment_is_not_also_a_duplicate(client, cat):
    await do_import(
        client, item("t1", "DMRC", cat("Travel", "Metro"), amount="60", spent_on="2026-12-12")
    )
    [s] = await suggest_full(client, pay("t1", "DMRC"))
    assert s["imported"] is True
    assert s["duplicate"] is None


async def test_old_clients_without_date_and_amount_still_work(client, cat):
    [s] = await suggest(client, "DMRC")
    assert s["duplicate"] is None
