"""Recent foods and favourites: the shortcuts behind one-tap logging."""

import pytest


@pytest.fixture
async def foods(client) -> dict[str, int]:
    return {f["name"]: f["id"] for f in (await client.get("/v1/foods")).json()}


async def eat(client, food_id, grams, day="2026-11-30", meal="lunch"):
    res = await client.post(
        "/v1/food-logs",
        json={"food_id": food_id, "quantity_g": grams, "meal": meal, "logged_on": day},
    )
    assert res.status_code == 201, res.text
    return res.json()


# ---------- recent foods ----------


async def test_recent_is_empty_for_a_new_user(client):
    res = await client.get("/v1/foods/recent")
    assert res.status_code == 200
    assert res.json() == []


async def test_recent_lists_each_food_once_newest_first_with_last_amount(client, foods):
    await eat(client, foods["Paneer"], 100, "2026-11-28")
    await eat(client, foods["Moong / toor dal (cooked)"], 150, "2026-11-29")
    await eat(client, foods["Paneer"], 200, "2026-11-30")  # paneer again, bigger portion

    recent = (await client.get("/v1/foods/recent")).json()
    assert [r["food"]["name"] for r in recent] == ["Paneer", "Moong / toor dal (cooked)"]
    assert recent[0]["quantity_g"] == 200  # the most recent amount
    assert recent[0]["times_logged"] == 2
    assert recent[1]["quantity_g"] == 150


async def test_recent_respects_limit(client, foods):
    for name in ["Paneer", "Tofu", "Oats", "Almonds"]:
        await eat(client, foods[name], 50)
    assert len((await client.get("/v1/foods/recent", params={"limit": 2})).json()) == 2
    assert (await client.get("/v1/foods/recent", params={"limit": 0})).status_code == 422


async def test_recent_is_per_user(client, client_b, foods):
    await eat(client, foods["Paneer"], 100)
    assert (await client_b.get("/v1/foods/recent")).json() == []


# ---------- favourites ----------


async def test_add_and_list_favourites(client, foods):
    res = await client.put(f"/v1/favorites/{foods['Paneer']}", json={"quantity_g": 150})
    assert res.status_code == 200
    assert res.json()["food"]["name"] == "Paneer"
    assert res.json()["quantity_g"] == 150

    favs = (await client.get("/v1/favorites")).json()
    assert [(f["food"]["name"], f["quantity_g"]) for f in favs] == [("Paneer", 150)]


async def test_favouriting_twice_updates_the_amount(client, foods):
    await client.put(f"/v1/favorites/{foods['Paneer']}", json={"quantity_g": 100})
    await client.put(f"/v1/favorites/{foods['Paneer']}", json={"quantity_g": 250})
    favs = (await client.get("/v1/favorites")).json()
    assert len(favs) == 1
    assert favs[0]["quantity_g"] == 250


async def test_favourites_are_sorted_by_name(client, foods):
    for name in ["Tofu", "Almonds", "Paneer"]:
        await client.put(f"/v1/favorites/{foods[name]}", json={"quantity_g": 50})
    names = [f["food"]["name"] for f in (await client.get("/v1/favorites")).json()]
    assert names == ["Almonds", "Paneer", "Tofu"]


async def test_remove_favourite(client, foods):
    await client.put(f"/v1/favorites/{foods['Paneer']}", json={"quantity_g": 100})
    assert (await client.delete(f"/v1/favorites/{foods['Paneer']}")).status_code == 204
    assert (await client.get("/v1/favorites")).json() == []
    # removing again is fine (idempotent)
    assert (await client.delete(f"/v1/favorites/{foods['Paneer']}")).status_code == 204


async def test_favourite_unknown_food_is_404(client):
    assert (await client.put("/v1/favorites/99999", json={"quantity_g": 100})).status_code == 404


@pytest.mark.parametrize("grams", [0, -5, 5001])
async def test_favourite_rejects_bad_amounts(client, foods, grams):
    res = await client.put(f"/v1/favorites/{foods['Paneer']}", json={"quantity_g": grams})
    assert res.status_code == 422


async def test_favourites_are_per_user(client, client_b, foods):
    await client.put(f"/v1/favorites/{foods['Paneer']}", json={"quantity_g": 100})
    assert (await client_b.get("/v1/favorites")).json() == []
    # B removing A's favourite does nothing to A
    await client_b.delete(f"/v1/favorites/{foods['Paneer']}")
    assert len((await client.get("/v1/favorites")).json()) == 1
