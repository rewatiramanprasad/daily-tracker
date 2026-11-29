from app.seed import DEFAULT_CATEGORIES


async def test_first_call_creates_profile_with_defaults(client):
    res = await client.get("/v1/me")
    assert res.status_code == 200
    body = res.json()
    assert body["email"] == "a@test.dev"
    assert body["weight_kg"] is None
    assert body["protein_goal"] == "standard"
    assert body["diet_type"] == "veg"
    assert body["currency"] == "INR"


async def test_first_call_seeds_default_categories(client, categories):
    assert set(categories) == set(DEFAULT_CATEGORIES)
    assert set(categories["Food"]["children"]) == {
        "Breakfast",
        "Lunch",
        "Dinner",
        "Snacks",
        "Groceries",
    }


async def test_repeat_calls_do_not_duplicate_categories(client):
    await client.get("/v1/me")
    await client.get("/v1/me")
    res = await client.get("/v1/categories")
    assert len(res.json()) == len(DEFAULT_CATEGORIES)


async def test_update_profile(client):
    res = await client.patch(
        "/v1/me", json={"weight_kg": 70, "protein_goal": "active", "diet_type": "eggetarian"}
    )
    assert res.status_code == 200
    body = res.json()
    assert float(body["weight_kg"]) == 70
    assert body["protein_goal"] == "active"
    assert body["diet_type"] == "eggetarian"
    # unchanged fields stay
    assert body["currency"] == "INR"


async def test_update_rejects_bad_values(client):
    assert (await client.patch("/v1/me", json={"weight_kg": 5})).status_code == 422
    assert (await client.patch("/v1/me", json={"diet_type": "keto"})).status_code == 422


async def test_users_are_isolated(client, client_b):
    await client.patch("/v1/me", json={"display_name": "Raman"})
    res = await client_b.get("/v1/me")
    assert res.json()["display_name"] is None
    assert res.json()["email"] == "b@test.dev"
