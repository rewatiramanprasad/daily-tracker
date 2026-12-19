import pytest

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


# ---------- payment details, so friends can pay back by UPI ----------


async def test_payment_details_start_empty(client):
    body = (await client.get("/v1/me")).json()
    assert body["upi_id"] is None
    assert body["upi_mobile"] is None


async def test_save_upi_id_lowercased_and_trimmed(client):
    res = await client.patch("/v1/me", json={"upi_id": "  Raman.P@OKAXIS "})
    assert res.status_code == 200
    assert res.json()["upi_id"] == "raman.p@okaxis"


@pytest.mark.parametrize("bad", ["raman", "raman@", "@okaxis", "ra man@okaxis", "a@b@c", "x@ok1"])
async def test_rejects_an_invalid_upi_id(client, bad):
    assert (await client.patch("/v1/me", json={"upi_id": bad})).status_code == 422


@pytest.mark.parametrize(
    ("typed", "saved"),
    [
        ("9876543210", "9876543210"),
        ("+91 98765 43210", "9876543210"),
        ("098765-43210", "9876543210"),
    ],
)
async def test_save_mobile_as_ten_digits(client, typed, saved):
    res = await client.patch("/v1/me", json={"upi_mobile": typed})
    assert res.status_code == 200
    assert res.json()["upi_mobile"] == saved


@pytest.mark.parametrize("bad", ["12345", "5876543210", "98765432101", "abcdefghij"])
async def test_rejects_an_invalid_mobile(client, bad):
    assert (await client.patch("/v1/me", json={"upi_mobile": bad})).status_code == 422


async def test_clear_payment_details(client):
    await client.patch("/v1/me", json={"upi_id": "raman@okaxis", "upi_mobile": "9876543210"})
    res = await client.patch("/v1/me", json={"upi_id": "", "upi_mobile": None})
    assert res.json()["upi_id"] is None
    assert res.json()["upi_mobile"] is None


async def test_reuses_a_profile_a_parallel_request_just_created(client, session, monkeypatch):
    """A new user's first page load sends several requests at once; each one may try to
    create the profile. The losers must reuse the winner's profile, not fail."""
    from app.routers.profile import get_or_create_profile
    from tests.conftest import USERS

    await client.get("/v1/me")  # the other request wins the race
    real_get = session.get
    calls = 0

    async def get_before_the_winner_committed(model, ident, **kw):
        nonlocal calls
        calls += 1
        return None if calls == 1 else await real_get(model, ident, **kw)

    monkeypatch.setattr(session, "get", get_before_the_winner_committed)
    profile = await get_or_create_profile(session, USERS["a"])

    assert profile.id == USERS["a"].id
    res = await client.get("/v1/categories")
    assert len(res.json()) == len(DEFAULT_CATEGORIES)
