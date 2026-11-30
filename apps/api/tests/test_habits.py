"""Daily habits (water, walk, gym…) with a daily target, counts and streaks."""

import pytest

TODAY = "2026-11-30"


async def create(client, **body):
    res = await client.post("/v1/habits", json={"name": "Water", **body})
    assert res.status_code == 201, res.text
    return res.json()


async def day(client, date=TODAY):
    res = await client.get("/v1/habits", params={"date": date})
    assert res.status_code == 200
    return res.json()


async def set_count(client, habit_id, count, date=TODAY):
    return await client.put(f"/v1/habits/{habit_id}/days/{date}", json={"count": count})


# ---------- creating ----------


async def test_no_habits_at_first(client):
    assert await day(client) == []


async def test_create_water_with_a_target(client):
    water = await create(client, emoji="💧", target=8, unit="glasses")
    assert water["name"] == "Water"
    assert water["target"] == 8
    assert water["unit"] == "glasses"
    [today] = await day(client)
    assert today["count"] == 0
    assert today["done"] is False
    assert today["streak"] == 0


async def test_simple_habit_defaults_to_once_a_day(client):
    gym = await create(client, name="Gym")
    assert gym["target"] == 1
    assert gym["unit"] is None


async def test_names_are_unique_per_user_ignoring_case(client, client_b):
    await create(client, name="Gym")
    assert (await client.post("/v1/habits", json={"name": " gym "})).status_code == 409
    assert (await client_b.post("/v1/habits", json={"name": "Gym"})).status_code == 201


@pytest.mark.parametrize(
    "bad",
    [{"name": ""}, {"name": "x" * 41}, {"name": "A", "target": 0}, {"name": "A", "target": 51}],
)
async def test_rejects_bad_habits(client, bad):
    assert (await client.post("/v1/habits", json=bad)).status_code == 422


async def test_listed_in_the_order_created(client):
    for name in ["Water", "Gym", "Read"]:
        await create(client, name=name)
    assert [h["name"] for h in await day(client)] == ["Water", "Gym", "Read"]


# ---------- logging a day ----------


async def test_count_glasses_until_the_target_is_reached(client):
    water = await create(client, target=8)
    res = await set_count(client, water["id"], 5)
    assert res.status_code == 200
    assert res.json()["count"] == 5
    assert res.json()["done"] is False
    res = await set_count(client, water["id"], 8)
    assert res.json()["done"] is True
    assert res.json()["streak"] == 1


async def test_going_over_the_target_is_fine(client):
    water = await create(client, target=8)
    assert (await set_count(client, water["id"], 10)).json()["done"] is True


async def test_setting_zero_clears_the_day(client):
    gym = await create(client, name="Gym")
    await set_count(client, gym["id"], 1)
    res = await set_count(client, gym["id"], 0)
    assert res.json()["count"] == 0
    assert res.json()["done"] is False


@pytest.mark.parametrize("bad", [-1, 1000])
async def test_rejects_bad_counts(client, bad):
    gym = await create(client, name="Gym")
    assert (await set_count(client, gym["id"], bad)).status_code == 422


async def test_each_day_is_separate(client):
    water = await create(client, target=8)
    await set_count(client, water["id"], 8, "2026-11-29")
    [today] = await day(client)
    assert today["count"] == 0
    [yesterday] = await day(client, "2026-11-29")
    assert yesterday["count"] == 8


# ---------- streaks ----------


async def test_streak_and_best_streak(client):
    gym = await create(client, name="Gym")
    for d in ["2026-11-20", "2026-11-21", "2026-11-22", "2026-11-28", "2026-11-29"]:
        await set_count(client, gym["id"], 1, d)
    [today] = await day(client)
    # Today isn't done yet, so the streak from yesterday is still alive.
    assert today["streak"] == 2
    assert today["best_streak"] == 3
    res = await set_count(client, gym["id"], 1)
    assert res.json()["streak"] == 3


async def test_days_below_target_dont_count_for_streaks(client):
    water = await create(client, target=8)
    await set_count(client, water["id"], 8, "2026-11-28")
    await set_count(client, water["id"], 3, "2026-11-29")  # missed the target
    await set_count(client, water["id"], 8)
    [today] = await day(client)
    assert today["streak"] == 1
    assert today["best_streak"] == 1


# ---------- editing, deleting, privacy ----------


async def test_change_the_target(client):
    water = await create(client, target=8)
    res = await client.patch(f"/v1/habits/{water['id']}", json={"target": 10, "emoji": "🥤"})
    assert res.status_code == 200
    assert res.json()["target"] == 10
    assert res.json()["emoji"] == "🥤"
    assert res.json()["name"] == "Water"


async def test_delete_a_habit_and_its_days(client):
    gym = await create(client, name="Gym")
    await set_count(client, gym["id"], 1)
    assert (await client.delete(f"/v1/habits/{gym['id']}")).status_code == 204
    assert await day(client) == []


async def test_habits_are_private(client, client_b):
    gym = await create(client, name="Gym")
    assert await day(client_b) == []
    assert (await set_count(client_b, gym["id"], 1)).status_code == 404
    assert (await client_b.patch(f"/v1/habits/{gym['id']}", json={"target": 2})).status_code == 404
    assert (await client_b.delete(f"/v1/habits/{gym['id']}")).status_code == 404
