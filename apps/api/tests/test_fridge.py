"""What's in my fridge: foods at home, used first when logging and in suggestions."""

import pytest


@pytest.fixture
async def foods(client):
    return {f["name"]: f["id"] for f in (await client.get("/v1/foods")).json()}


async def test_fridge_is_empty_for_a_new_user(client):
    res = await client.get("/v1/fridge")
    assert res.status_code == 200
    assert res.json() == []


async def test_add_foods_to_the_fridge_listed_by_name(client, foods):
    for name in ["Paneer", "Curd / dahi"]:
        res = await client.put(f"/v1/fridge/{foods[name]}")
        assert res.status_code == 200
        assert res.json()["name"] == name
    names = [f["name"] for f in (await client.get("/v1/fridge")).json()]
    assert names == ["Curd / dahi", "Paneer"]


async def test_adding_twice_keeps_one(client, foods):
    await client.put(f"/v1/fridge/{foods['Paneer']}")
    await client.put(f"/v1/fridge/{foods['Paneer']}")
    assert len((await client.get("/v1/fridge")).json()) == 1


async def test_unknown_food_is_404(client):
    assert (await client.put("/v1/fridge/99999")).status_code == 404


async def test_remove_from_the_fridge(client, foods):
    await client.put(f"/v1/fridge/{foods['Paneer']}")
    assert (await client.delete(f"/v1/fridge/{foods['Paneer']}")).status_code == 204
    assert (await client.get("/v1/fridge")).json() == []
    # removing again is fine (already gone)
    assert (await client.delete(f"/v1/fridge/{foods['Paneer']}")).status_code == 204


async def test_fridge_is_per_user(client, client_b, foods):
    await client.put(f"/v1/fridge/{foods['Paneer']}")
    assert (await client_b.get("/v1/fridge")).json() == []
    await client_b.delete(f"/v1/fridge/{foods['Paneer']}")  # can't empty someone else's
    assert len((await client.get("/v1/fridge")).json()) == 1


async def test_suggestions_use_fridge_foods_first_and_mark_them(client, foods):
    await client.patch("/v1/me", json={"weight_kg": "70", "diet_type": "veg"})
    await client.put(f"/v1/fridge/{foods['Curd / dahi']}")
    day = (await client.get("/v1/protein/day", params={"date": "2026-11-30"})).json()
    first = day["suggestions"][0]
    assert first["food"]["name"] == "Curd / dahi"
    assert first["in_fridge"] is True
    assert all(s["in_fridge"] is False for s in day["suggestions"][1:])
