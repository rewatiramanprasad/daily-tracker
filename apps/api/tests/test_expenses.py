from decimal import Decimal

import pytest


@pytest.fixture
def sub(categories):
    """sub("Food", "Lunch") -> category id"""
    return lambda top, child: categories[top]["children"][child]["id"]


async def add(client, category_id, amount, spent_on, **extra):
    res = await client.post(
        "/v1/expenses",
        json={"category_id": category_id, "amount": amount, "spent_on": spent_on, **extra},
    )
    assert res.status_code == 201, res.text
    return res.json()


# ---------- create / list / delete ----------


async def test_create_expense(client, sub):
    body = await add(
        client, sub("Food", "Lunch"), "120.50", "2026-11-30", payment_mode="cash", note="Thali"
    )
    assert Decimal(body["amount"]) == Decimal("120.50")
    assert body["payment_mode"] == "cash"
    assert body["note"] == "Thali"
    assert body["id"]


async def test_payment_mode_defaults_to_upi(client, sub):
    body = await add(client, sub("Travel", "Metro"), 40, "2026-11-30")
    assert body["payment_mode"] == "upi"


@pytest.mark.parametrize("amount", [0, -10, "12.345"])
async def test_rejects_invalid_amount(client, sub, amount):
    res = await client.post(
        "/v1/expenses",
        json={"category_id": sub("Food", "Lunch"), "amount": amount, "spent_on": "2026-11-30"},
    )
    assert res.status_code == 422


async def test_cannot_log_into_another_users_category(client_b, sub):
    res = await client_b.post(
        "/v1/expenses",
        json={"category_id": sub("Food", "Lunch"), "amount": 10, "spent_on": "2026-11-30"},
    )
    assert res.status_code == 404


async def test_list_expenses_in_date_range_newest_first(client, sub):
    await add(client, sub("Food", "Breakfast"), 50, "2026-11-01")
    await add(client, sub("Food", "Lunch"), 100, "2026-11-15")
    await add(client, sub("Food", "Dinner"), 200, "2026-11-30")
    await add(client, sub("Food", "Dinner"), 999, "2026-12-01")  # outside range

    res = await client.get("/v1/expenses", params={"from": "2026-11-01", "to": "2026-11-30"})
    assert res.status_code == 200
    assert [Decimal(e["amount"]) for e in res.json()] == [200, 100, 50]


async def test_list_only_shows_own_expenses(client, client_b, sub):
    await add(client, sub("Food", "Lunch"), 100, "2026-11-15")
    await client_b.get("/v1/me")
    res = await client_b.get("/v1/expenses", params={"from": "2026-01-01", "to": "2026-12-31"})
    assert res.json() == []


async def test_delete_expense(client, sub):
    e = await add(client, sub("Food", "Lunch"), 100, "2026-11-15")
    assert (await client.delete(f"/v1/expenses/{e['id']}")).status_code == 204
    res = await client.get("/v1/expenses", params={"from": "2026-11-01", "to": "2026-11-30"})
    assert res.json() == []


async def test_cannot_delete_another_users_expense(client, client_b, sub):
    e = await add(client, sub("Food", "Lunch"), 100, "2026-11-15")
    assert (await client_b.delete(f"/v1/expenses/{e['id']}")).status_code == 404


# ---------- monthly summary ----------


async def test_monthly_summary_rolls_up_subcategories(client, sub, categories):
    await add(client, sub("Food", "Breakfast"), "60.00", "2026-11-02")
    await add(client, sub("Food", "Lunch"), "150.00", "2026-11-02")
    await add(client, sub("Food", "Lunch"), "130.00", "2026-11-03")
    await add(client, sub("Travel", "Metro"), "40.00", "2026-11-03")
    await add(client, categories["Miscellaneous"]["id"], "25.00", "2026-11-30")  # top-level
    await add(client, sub("Food", "Lunch"), "500.00", "2026-10-31")  # other month

    res = await client.get("/v1/expenses/summary/monthly", params={"year": 2026, "month": 11})
    assert res.status_code == 200
    s = res.json()
    assert Decimal(s["total"]) == Decimal("405.00")

    by_cat = {c["name"]: c for c in s["by_category"]}
    assert list(by_cat) == ["Food", "Travel", "Miscellaneous"]  # biggest first
    assert Decimal(by_cat["Food"]["total"]) == Decimal("340.00")
    food_subs = {x["name"]: Decimal(x["total"]) for x in by_cat["Food"]["subcategories"]}
    assert food_subs == {"Lunch": Decimal("280.00"), "Breakfast": Decimal("60.00")}
    assert by_cat["Miscellaneous"]["subcategories"] == []


async def test_monthly_summary_handles_december(client, sub):
    await add(client, sub("Food", "Lunch"), 100, "2026-12-31")
    await add(client, sub("Food", "Lunch"), 999, "2027-01-01")
    s = (
        await client.get("/v1/expenses/summary/monthly", params={"year": 2026, "month": 12})
    ).json()
    assert Decimal(s["total"]) == 100


async def test_monthly_summary_empty(client):
    s = (
        await client.get("/v1/expenses/summary/monthly", params={"year": 2026, "month": 11})
    ).json()
    assert Decimal(s["total"]) == 0
    assert s["by_category"] == []


async def test_monthly_summary_validates_month(client):
    res = await client.get("/v1/expenses/summary/monthly", params={"year": 2026, "month": 13})
    assert res.status_code == 422


# ---------- yearly summary ----------


async def test_yearly_summary_by_month_and_category(client, sub):
    await add(client, sub("Food", "Lunch"), 100, "2026-01-10")
    await add(client, sub("Food", "Lunch"), 50, "2026-01-20")
    await add(client, sub("Travel", "Fuel"), 300, "2026-11-05")
    await add(client, sub("Travel", "Fuel"), 999, "2025-12-31")  # other year

    s = (await client.get("/v1/expenses/summary/yearly", params={"year": 2026})).json()
    assert Decimal(s["total"]) == 450
    months = {m["month"]: Decimal(m["total"]) for m in s["by_month"]}
    assert len(months) == 12  # every month present, zeros included
    assert months[1] == 150
    assert months[11] == 300
    assert months[6] == 0
    assert {c["name"]: Decimal(c["total"]) for c in s["by_category"]} == {
        "Travel": 300,
        "Food": 150,
    }


async def test_summaries_are_per_user(client, client_b, sub):
    await add(client, sub("Food", "Lunch"), 100, "2026-11-10")
    await client_b.get("/v1/me")
    s = (await client_b.get("/v1/expenses/summary/yearly", params={"year": 2026})).json()
    assert Decimal(s["total"]) == 0
