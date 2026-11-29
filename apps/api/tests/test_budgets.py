from decimal import Decimal

import pytest


@pytest.fixture
def cat(categories):
    """cat("Food") -> top-level id; cat("Food", "Lunch") -> subcategory id."""

    def get(top, child=None):
        return categories[top]["children"][child]["id"] if child else categories[top]["id"]

    return get


async def spend(client, category_id, amount, day="2026-11-15"):
    res = await client.post(
        "/v1/expenses", json={"category_id": category_id, "amount": amount, "spent_on": day}
    )
    assert res.status_code == 201, res.text


async def status_for(client, year=2026, month=11) -> dict[str, dict]:
    res = await client.get("/v1/budgets/status", params={"year": year, "month": month})
    assert res.status_code == 200, res.text
    return {b["name"]: b for b in res.json()}


# ---------- set / list / remove ----------


async def test_set_and_list_budgets(client, cat):
    res = await client.put(f"/v1/budgets/{cat('Food')}", json={"amount": "6000"})
    assert res.status_code == 200
    assert Decimal(res.json()["amount"]) == 6000
    assert res.json()["name"] == "Food"

    await client.put(f"/v1/budgets/{cat('Travel')}", json={"amount": "2000.50"})
    budgets = {b["name"]: Decimal(b["amount"]) for b in (await client.get("/v1/budgets")).json()}
    assert budgets == {"Food": 6000, "Travel": Decimal("2000.50")}


async def test_setting_again_updates_the_amount(client, cat):
    await client.put(f"/v1/budgets/{cat('Food')}", json={"amount": "6000"})
    await client.put(f"/v1/budgets/{cat('Food')}", json={"amount": "7500"})
    budgets = (await client.get("/v1/budgets")).json()
    assert len(budgets) == 1
    assert Decimal(budgets[0]["amount"]) == 7500


async def test_remove_budget(client, cat):
    await client.put(f"/v1/budgets/{cat('Food')}", json={"amount": "6000"})
    assert (await client.delete(f"/v1/budgets/{cat('Food')}")).status_code == 204
    assert (await client.get("/v1/budgets")).json() == []


async def test_budgets_are_for_top_level_categories_only(client, cat):
    res = await client.put(f"/v1/budgets/{cat('Food', 'Lunch')}", json={"amount": "100"})
    assert res.status_code == 422


@pytest.mark.parametrize("amount", ["0", "-10", "12.345"])
async def test_rejects_bad_amounts(client, cat, amount):
    res = await client.put(f"/v1/budgets/{cat('Food')}", json={"amount": amount})
    assert res.status_code == 422


async def test_cannot_budget_another_users_category(client, client_b, cat):
    await client_b.get("/v1/me")
    res = await client_b.put(f"/v1/budgets/{cat('Food')}", json={"amount": "100"})
    assert res.status_code == 404


# ---------- status for a month ----------


async def test_status_includes_subcategory_spending(client, cat):
    await client.put(f"/v1/budgets/{cat('Food')}", json={"amount": "1000"})
    await spend(client, cat("Food", "Lunch"), "300")
    await spend(client, cat("Food", "Dinner"), "200")
    await spend(client, cat("Food"), "100")  # spent on the top-level category itself

    food = (await status_for(client))["Food"]
    assert Decimal(food["limit"]) == 1000
    assert Decimal(food["spent"]) == 600
    assert Decimal(food["remaining"]) == 400
    assert food["percent"] == 60
    assert food["status"] == "ok"


@pytest.mark.parametrize(
    ("spent", "expected", "percent"),
    [("799", "ok", 79), ("800", "near", 80), ("1000", "near", 100), ("1000.01", "over", 100)],
)
async def test_status_thresholds(client, cat, spent, expected, percent):
    await client.put(f"/v1/budgets/{cat('Travel')}", json={"amount": "1000"})
    await spend(client, cat("Travel", "Metro"), spent)
    travel = (await status_for(client))["Travel"]
    assert travel["status"] == expected
    assert travel["percent"] == percent


async def test_over_budget_shows_negative_remaining(client, cat):
    await client.put(f"/v1/budgets/{cat('Travel')}", json={"amount": "500"})
    await spend(client, cat("Travel", "Fuel"), "650")
    travel = (await status_for(client))["Travel"]
    assert Decimal(travel["remaining"]) == -150
    assert travel["status"] == "over"


async def test_status_with_no_spending(client, cat):
    await client.put(f"/v1/budgets/{cat('Health')}", json={"amount": "2000"})
    health = (await status_for(client))["Health"]
    assert Decimal(health["spent"]) == 0
    assert health["percent"] == 0
    assert health["status"] == "ok"


async def test_status_only_counts_that_month(client, cat):
    await client.put(f"/v1/budgets/{cat('Food')}", json={"amount": "1000"})
    await spend(client, cat("Food", "Lunch"), "900", "2026-10-31")
    await spend(client, cat("Food", "Lunch"), "100", "2026-11-01")
    assert Decimal((await status_for(client))["Food"]["spent"]) == 100


async def test_status_lists_only_budgeted_categories_most_used_first(client, cat):
    await client.put(f"/v1/budgets/{cat('Food')}", json={"amount": "1000"})
    await client.put(f"/v1/budgets/{cat('Travel')}", json={"amount": "100"})
    await spend(client, cat("Food", "Lunch"), "100")  # 10%
    await spend(client, cat("Travel", "Metro"), "90")  # 90%
    await spend(client, cat("Shopping", "Clothes"), "5000")  # no budget
    res = await client.get("/v1/budgets/status", params={"year": 2026, "month": 11})
    assert [b["name"] for b in res.json()] == ["Travel", "Food"]


async def test_status_is_per_user(client, client_b, cat):
    await client.put(f"/v1/budgets/{cat('Food')}", json={"amount": "1000"})
    await client_b.get("/v1/me")
    res = await client_b.get("/v1/budgets/status", params={"year": 2026, "month": 11})
    assert res.json() == []
