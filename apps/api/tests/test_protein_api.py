from decimal import Decimal

import pytest


@pytest.fixture
async def foods(client) -> dict[str, dict]:
    res = await client.get("/v1/foods")
    assert res.status_code == 200
    return {f["name"]: f for f in res.json()}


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


# ---------- daily protein view ----------
