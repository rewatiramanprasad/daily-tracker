from decimal import Decimal

import pytest


@pytest.fixture
async def foods(client) -> dict[str, int]:
    return {f["name"]: f["id"] for f in (await client.get("/v1/foods")).json()}


@pytest.fixture
def lunch(categories) -> str:
    return categories["Food"]["children"]["Lunch"]["id"]


async def eat(client, food_id, grams, day):
    res = await client.post(
        "/v1/food-logs",
        json={"food_id": food_id, "quantity_g": grams, "meal": "lunch", "logged_on": day},
    )
    assert res.status_code == 201, res.text


async def spend(client, category_id, amount, day):
    res = await client.post(
        "/v1/expenses", json={"category_id": category_id, "amount": amount, "spent_on": day}
    )
    assert res.status_code == 201, res.text


async def month(client, year=2026, m=11):
    res = await client.get("/v1/calendar", params={"year": year, "month": m})
    assert res.status_code == 200, res.text
    return res.json()


def by_date(body) -> dict[str, dict]:
    return {d["date"]: d for d in body["days"]}


async def test_returns_every_day_of_the_month(client):
    body = await month(client, 2026, 11)
    assert (body["year"], body["month"]) == (2026, 11)
    assert len(body["days"]) == 30
    assert body["days"][0]["date"] == "2026-11-01"
    assert body["days"][-1]["date"] == "2026-11-30"


@pytest.mark.parametrize(("year", "m", "days"), [(2026, 2, 28), (2028, 2, 29), (2026, 12, 31)])
async def test_month_lengths(client, year, m, days):
    assert len((await month(client, year, m))["days"]) == days


async def test_days_without_logs_are_null_not_zero(client):
    day = by_date(await month(client))["2026-11-15"]
    assert day["protein_g"] is None
    assert day["protein_logs"] == 0
    assert day["spent"] is None
    assert day["expense_count"] == 0


async def test_sums_protein_per_day(client, foods):
    await eat(client, foods["Paneer"], 100, "2026-11-10")  # 18 g
    await eat(client, foods["Milk (toned)"], 250, "2026-11-10")  # 8 g
    await eat(client, foods["Paneer"], 50, "2026-11-11")  # 9 g
    days = by_date(await month(client))
    assert Decimal(days["2026-11-10"]["protein_g"]) == Decimal("26.0")
    assert days["2026-11-10"]["protein_logs"] == 2
    assert Decimal(days["2026-11-11"]["protein_g"]) == Decimal("9.0")
    assert days["2026-11-12"]["protein_g"] is None


async def test_sums_spending_per_day(client, lunch):
    await spend(client, lunch, "120.50", "2026-11-10")
    await spend(client, lunch, "30.00", "2026-11-10")
    await spend(client, lunch, "99.00", "2026-11-30")
    days = by_date(await month(client))
    assert Decimal(days["2026-11-10"]["spent"]) == Decimal("150.50")
    assert days["2026-11-10"]["expense_count"] == 2
    assert Decimal(days["2026-11-30"]["spent"]) == Decimal("99.00")


async def test_ignores_other_months(client, foods, lunch):
    await eat(client, foods["Paneer"], 100, "2026-10-31")
    await spend(client, lunch, "500", "2026-12-01")
    body = await month(client)
    assert all(d["protein_g"] is None and d["spent"] is None for d in body["days"])


async def test_includes_the_protein_target(client):
    assert (await month(client))["protein_target_g"] is None
    await client.patch("/v1/me", json={"weight_kg": 70, "protein_goal": "active"})
    assert (await month(client))["protein_target_g"] == 84


async def test_only_shows_own_data(client, client_b, foods, lunch):
    await eat(client, foods["Paneer"], 100, "2026-11-10")
    await spend(client, lunch, "100", "2026-11-10")
    day = by_date(await month(client_b))["2026-11-10"]
    assert day["protein_g"] is None
    assert day["spent"] is None


@pytest.mark.parametrize("params", [{"year": 2026, "month": 13}, {"year": 1999, "month": 1}, {}])
async def test_validates_query(client, params):
    assert (await client.get("/v1/calendar", params=params)).status_code == 422
