async def test_create_top_level_category(client, categories):
    res = await client.post("/v1/categories", json={"name": "Education", "icon": "📚"})
    assert res.status_code == 201
    assert res.json()["name"] == "Education"
    tree = (await client.get("/v1/categories")).json()
    assert "Education" in {c["name"] for c in tree}


async def test_create_subcategory(client, categories):
    travel = categories["Travel"]
    res = await client.post("/v1/categories", json={"name": "Rapido", "parent_id": travel["id"]})
    assert res.status_code == 201
    tree = {c["name"]: c for c in (await client.get("/v1/categories")).json()}
    assert "Rapido" in {c["name"] for c in tree["Travel"]["children"]}


async def test_only_two_levels_allowed(client, categories):
    lunch = categories["Food"]["children"]["Lunch"]
    res = await client.post("/v1/categories", json={"name": "Office", "parent_id": lunch["id"]})
    assert res.status_code == 422


async def test_duplicate_name_under_same_parent_is_rejected(client, categories):
    food = categories["Food"]
    res = await client.post("/v1/categories", json={"name": "Lunch", "parent_id": food["id"]})
    assert res.status_code == 409


async def test_duplicate_top_level_name_is_rejected(client, categories):
    res = await client.post("/v1/categories", json={"name": "Food"})
    assert res.status_code == 409


async def test_cannot_use_another_users_category_as_parent(client, client_b, categories):
    res = await client_b.post(
        "/v1/categories", json={"name": "Hack", "parent_id": categories["Food"]["id"]}
    )
    assert res.status_code == 404
