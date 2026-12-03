async def test_without_a_sign_gives_the_weekday_colour(client):
    res = await client.get("/v1/outfit", params={"date": "2026-11-30"})
    assert res.status_code == 200
    body = res.json()
    assert body["sign"] is None
    assert body["weekday"] == "Monday"
    assert body["planet"] == "Moon"
    assert body["wear"] == {"name": "White", "hex": "#F8FAFC"}
    assert body["accent"] is None
    assert [c["name"] for c in body["day_colours"]] == ["White", "Silver"]


async def test_uses_the_sign_saved_on_the_profile(client):
    res = await client.patch("/v1/me", json={"zodiac_sign": "sagittarius"})
    assert res.status_code == 200
    assert res.json()["zodiac_sign"] == "sagittarius"
    body = (await client.get("/v1/outfit", params={"date": "2026-12-03"})).json()
    assert body["sign"] == "sagittarius"
    assert body["wear"]["name"] == "Yellow"
    assert body["accent"]["name"] == "Purple"
    assert body["planet_day"] is True
    assert [c["name"] for c in body["sign_colours"]] == ["Purple", "Yellow"]


async def test_rejects_an_unknown_sign(client):
    assert (await client.patch("/v1/me", json={"zodiac_sign": "dragon"})).status_code == 422


async def test_clear_the_sign(client):
    await client.patch("/v1/me", json={"zodiac_sign": "leo"})
    res = await client.patch("/v1/me", json={"zodiac_sign": None})
    assert res.json()["zodiac_sign"] is None


async def test_needs_a_date(client):
    assert (await client.get("/v1/outfit")).status_code == 422
