from decimal import Decimal

import pytest


@pytest.fixture
async def foods(client) -> dict[str, dict]:
    res = await client.get("/v1/foods")
    assert res.status_code == 200
    return {f["name"]: f for f in res.json()}


async def log(client, food_id, quantity_g, meal="lunch", logged_on="2026-11-30"):
    res = await client.post(
        "/v1/food-logs",
        json={"food_id": food_id, "quantity_g": quantity_g, "meal": meal, "logged_on": logged_on},
    )
    assert res.status_code == 201, res.text
    return res.json()


async def day(client, d="2026-11-30"):
    res = await client.get("/v1/protein/day", params={"date": d})
    assert res.status_code == 200, res.text
    return res.json()


# ---------- food catalogue ----------


async def test_food_catalogue_lists_seeded_foods(foods):
    assert "Paneer" in foods
    assert Decimal(foods["Paneer"]["protein_per_100g"]) == 18
    assert foods["Paneer"]["serving_label"] == "100 g"


async def test_food_catalogue_filters_by_what_the_diet_allows(client):
    res = await client.get("/v1/foods", params={"diet": "veg"})
    diets = {f["diet_type"] for f in res.json()}
    assert diets == {"veg", "vegan"}


async def test_food_search(client):
    res = await client.get("/v1/foods", params={"q": "dal"})
    assert [f["name"] for f in res.json()] == ["Moong / toor dal (cooked)"]


# ---------- logging ----------


async def test_log_food_returns_protein(client, foods):
    entry = await log(client, foods["Paneer"]["id"], 150, meal="dinner")
    assert entry["food_name"] == "Paneer"
    assert Decimal(entry["protein_g"]) == Decimal("27.0")  # 18 g/100 g x 150 g
    assert entry["meal"] == "dinner"


async def test_log_unknown_food_is_404(client):
    res = await client.post(
        "/v1/food-logs",
        json={"food_id": 99999, "quantity_g": 100, "meal": "lunch", "logged_on": "2026-11-30"},
    )
    assert res.status_code == 404


async def test_delete_log(client, foods):
    entry = await log(client, foods["Paneer"]["id"], 100)
    assert (await client.delete(f"/v1/food-logs/{entry['id']}")).status_code == 204
    assert (await day(client))["logs"] == []


async def test_cannot_delete_another_users_log(client, client_b, foods):
    entry = await log(client, foods["Paneer"]["id"], 100)
    assert (await client_b.delete(f"/v1/food-logs/{entry['id']}")).status_code == 404


# ---------- daily protein view ----------


async def test_day_without_weight_has_no_target(client):
    d = await day(client)
    assert d["target_g"] is None
    assert d["remaining_g"] is None
    assert d["suggestions"] == []
    assert Decimal(d["consumed_g"]) == 0


async def test_day_target_remaining_and_suggestions(client, foods):
    await client.patch("/v1/me", json={"weight_kg": 70, "diet_type": "veg"})
    await log(client, foods["Paneer"]["id"], 100, meal="lunch")  # 18 g
    await log(client, foods["Milk (toned)"]["id"], 250, meal="breakfast")  # 8 g
    await log(client, foods["Paneer"]["id"], 100, logged_on="2026-11-29")  # other day

    d = await day(client)
    assert d["target_g"] == 70
    assert Decimal(d["consumed_g"]) == 26
    assert Decimal(d["remaining_g"]) == 44
    assert len(d["logs"]) == 2

    suggested = d["suggestions"]
    assert suggested, "should suggest foods to cover the remaining 44 g"
    assert all(s["food"]["diet_type"] in {"veg", "vegan"} for s in suggested)
    assert sum(Decimal(s["protein_g"]) for s in suggested) >= 44


async def test_goal_reached_means_no_suggestions(client, foods):
    await client.patch("/v1/me", json={"weight_kg": 50, "diet_type": "nonveg"})
    await log(client, foods["Chicken breast (cooked)"]["id"], 200)  # 62 g > 50 g
    d = await day(client)
    assert Decimal(d["remaining_g"]) == 0
    assert d["suggestions"] == []


async def test_day_is_per_user(client, client_b, foods):
    await log(client, foods["Paneer"]["id"], 100)
    d = await day(client_b)
    assert d["logs"] == []
