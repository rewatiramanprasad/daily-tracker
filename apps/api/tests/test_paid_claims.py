"""'I've paid' claims between connected friends, and matching money received in a GPay export.

User A (Raman) pays for things; user B (Adarsh) owes him. Adarsh pays by UPI, taps
'I've paid', Raman gets a push and confirms (or says it never arrived).
"""

from decimal import Decimal

import pytest

from app.config import Settings, get_settings
from app.push import get_sender

MONTH = {"from": "2026-12-01", "to": "2026-12-31"}
SUB = {"endpoint": "https://push.example/{who}", "keys": {"p256dh": "BKey", "auth": "auth"}}


@pytest.fixture
def sent(_app):
    """Fake Web Push: records (endpoint, payload) for every notification."""
    calls: list[tuple[str, dict]] = []

    async def fake(sub, payload: dict) -> bool:
        calls.append((sub.endpoint, payload))
        return True

    _app.dependency_overrides[get_sender] = lambda: fake
    _app.dependency_overrides[get_settings] = lambda: Settings(vapid_private_key="priv")
    return calls


async def first_category(c) -> str:
    return (await c.get("/v1/categories")).json()[0]["children"][0]["id"]


async def split(c, friend: str, total: str, share: str, on: str = "2026-12-10"):
    res = await c.post(
        "/v1/expenses",
        json={
            "category_id": await first_category(c),
            "amount": total,
            "spent_on": on,
            "splits": [{"friend_name": friend, "amount": share}],
        },
    )
    assert res.status_code == 201, res.text


async def friend(c, name: str) -> dict:
    return next(f for f in (await c.get("/v1/friends")).json() if f["name"] == name)


async def statement(c, name: str) -> dict:
    res = await c.get(f"/v1/friends/{(await friend(c, name))['id']}/statement", params=MONTH)
    assert res.status_code == 200, res.text
    return res.json()


@pytest.fixture
async def connected(client, client_b, sent):
    """Raman paid ₹1200 for dinner, Adarsh owes ₹600; both connected, both have a phone."""
    await client.patch("/v1/me", json={"display_name": "Raman"})
    await client_b.patch("/v1/me", json={"display_name": "Adarsh"})
    await split(client, "Adarsh", "1200", "600")
    adarsh = await friend(client, "Adarsh")
    token = (await client.post(f"/v1/friends/{adarsh['id']}/invite")).json()["token"]
    assert (await client_b.post(f"/v1/invites/{token}/accept", json={})).status_code == 200
    for c, who in ((client, "raman"), (client_b, "adarsh")):
        sub = {**SUB, "endpoint": SUB["endpoint"].format(who=who)}
        assert (await c.post("/v1/push/subscriptions", json=sub)).status_code == 201


async def claim(c, name: str, **body):
    f = await friend(c, name)
    return await c.post(f"/v1/friends/{f['id']}/claim", params=MONTH, json=body)


async def confirm(c, name: str, action: str = "confirm"):
    f = await friend(c, name)
    return await c.post(f"/v1/friends/{f['id']}/claim/{action}")


# ---------- claiming ----------


async def test_claiming_marks_shares_waiting_and_pings_the_payer(client_b, connected, sent):
    res = await claim(client_b, "Raman", utr="432112345678")
    assert res.status_code == 200, res.text
    s = res.json()
    assert s["claim"] == {"amount": "600.00", "utr": "432112345678", "by": "me"}
    assert all(i["claimed"] for i in s["items"])
    assert all(not i["paid"] for i in s["items"])
    [(endpoint, payload)] = sent
    assert endpoint.endswith("/raman")
    assert payload == {
        "title": "💸 Adarsh says they paid you ₹600.00",
        "body": "UPI ref 432112345678 · Tap to confirm you got it",
        "url": "/split",
        "tag": "claim",
    }


async def test_the_payer_sees_the_claim_waiting_for_them(client, client_b, connected):
    await claim(client_b, "Raman")
    s = await statement(client, "Adarsh")
    assert s["claim"] == {"amount": "600.00", "utr": None, "by": "them"}
    assert (await friend(client, "Adarsh"))["claim_pending"] is True
    assert (await friend(client_b, "Raman"))["claim_pending"] is False


async def test_a_claim_is_for_the_net_balance_both_ways(client, client_b, connected):
    await split(client_b, "Raman", "400", "200")  # Adarsh paid for Raman's auto
    res = await claim(client_b, "Raman")
    assert res.json()["claim"]["amount"] == "400.00"


async def test_cannot_claim_when_you_owe_nothing(client, client_b, connected):
    assert (await claim(client, "Adarsh")).status_code == 409  # Raman owes Adarsh nothing
    await claim(client_b, "Raman")
    assert (await claim(client_b, "Raman")).status_code == 409  # already claimed


async def test_claims_need_a_connected_friend(client, client_b, sent):
    await split(client, "Rahul", "100", "50")
    assert (await claim(client, "Rahul")).status_code == 409


async def test_utr_must_look_like_a_upi_reference(client_b, connected):
    assert (await claim(client_b, "Raman", utr="12 34")).status_code == 422
    assert (await claim(client_b, "Raman", utr="x" * 40)).status_code == 422


# ---------- confirming ----------


async def test_confirming_marks_everything_paid_and_tells_the_friend(
    client, client_b, connected, sent
):
    await split(client_b, "Raman", "400", "200")
    await claim(client_b, "Raman")
    sent.clear()
    res = await confirm(client, "Adarsh")
    assert res.status_code == 200, res.text
    assert res.json()["claim"] is None
    assert Decimal(res.json()["net"]) == 0
    assert all(i["paid"] for i in res.json()["items"])
    [(endpoint, payload)] = sent
    assert endpoint.endswith("/adarsh")
    assert payload["title"] == "✅ Raman got your ₹400.00"
    s = await statement(client_b, "Raman")
    assert Decimal(s["i_owe"]) == 0 and Decimal(s["total_share"]) == 0


async def test_only_the_person_who_was_paid_can_confirm(client, client_b, connected):
    await claim(client_b, "Raman")
    assert (await confirm(client_b, "Raman")).status_code == 409
    assert (await confirm(client_b, "Raman", "reject")).status_code == 409


async def test_not_received_clears_the_claim(client, client_b, connected, sent):
    await claim(client_b, "Raman")
    sent.clear()
    res = await confirm(client, "Adarsh", "reject")
    assert res.status_code == 200
    assert res.json()["claim"] is None
    assert Decimal(res.json()["total_share"]) == Decimal("600")
    assert sent[0][1]["title"] == "❌ Raman hasn't received your ₹600.00 yet"
    assert (await claim(client_b, "Raman")).status_code == 200  # can claim again


async def test_confirm_with_nothing_claimed(client, connected):
    assert (await confirm(client, "Adarsh")).status_code == 409


async def test_undoing_a_paid_share_clears_its_claim(client, client_b, connected):
    await claim(client_b, "Raman")
    await confirm(client, "Adarsh")
    [item] = (await statement(client, "Adarsh"))["items"]
    await client.put(f"/v1/splits/{item['split_id']}/paid", json={"paid": False})
    [item] = (await statement(client, "Adarsh"))["items"]
    assert item["paid"] is False and item["claimed"] is False


# ---------- matching money received in a GPay export ----------


async def received(c, *items):
    res = await c.post("/v1/imports/received", json={"items": list(items)})
    assert res.status_code == 200, res.text
    return res.json()


def money_in(ref, payer, amount, date="2026-12-15"):
    return {"ref": ref, "payer": payer, "amount": amount, "date": date}


async def test_money_received_matches_a_claim(client, client_b, connected):
    await claim(client_b, "Raman")
    adarsh = await friend(client, "Adarsh")
    out = await received(client, money_in("r1", "ADARSH RAJ", "600.00"))
    assert out == [
        {
            "ref": "r1",
            "friend_id": adarsh["id"],
            "friend_name": "Adarsh",
            "amount": "600.00",
            "kind": "claim",
            "up_to": "2026-12-15",
        }
    ]


async def test_money_received_matches_what_a_friend_owes_even_without_the_app(client, sent):
    await split(client, "Rahul Sharma", "300", "150", on="2026-12-01")
    await split(client, "Rahul Sharma", "100", "50", on="2026-12-20")  # after the payment
    out = await received(
        client,
        money_in("r1", "RAHUL SHARMA", "150.00", date="2026-12-05"),
        money_in("r2", "Rahul", "999.00"),  # wrong amount
        money_in("r3", "Priya", "150.00"),  # wrong person
    )
    assert [(m["ref"], m["kind"], m["amount"], m["up_to"]) for m in out] == [
        ("r1", "owed", "150.00", "2026-12-05")
    ]


async def test_each_friend_is_matched_once(client, sent):
    await split(client, "Rahul", "300", "150")
    out = await received(
        client, money_in("r1", "Rahul", "150.00"), money_in("r2", "Rahul", "150.00")
    )
    assert [m["ref"] for m in out] == ["r1"]


async def test_nothing_matches_once_paid(client, sent):
    await split(client, "Rahul", "300", "150")
    rahul = await friend(client, "Rahul")
    await client.post(
        f"/v1/friends/{rahul['id']}/settle", params={"from": "2000-01-01", "to": "2026-12-31"}
    )
    assert await received(client, money_in("r1", "Rahul", "150.00")) == []


async def test_received_matching_is_private(client, client_b, sent):
    await split(client, "Rahul", "300", "150")
    assert await received(client_b, money_in("r1", "Rahul", "150.00")) == []


async def test_a_push_failure_never_blocks_the_claim(client_b, connected, _app):
    async def broken(sub, payload: dict) -> bool:
        raise RuntimeError("VAPID key missing")

    _app.dependency_overrides[get_sender] = lambda: broken
    res = await claim(client_b, "Raman")
    assert res.status_code == 200
    assert res.json()["claim"]["by"] == "me"


# ---------- QA findings ----------


async def test_disconnecting_clears_waiting_claims(client, client_b, connected):
    await claim(client_b, "Raman")
    raman = await friend(client_b, "Raman")
    await client_b.delete(f"/v1/friends/{raman['id']}/link")
    s = await statement(client, "Adarsh")
    assert s["claim"] is None
    assert not any(i["claimed"] for i in s["items"])
    assert (await friend(client, "Adarsh"))["claim_pending"] is False


async def test_the_payer_sees_a_claim_from_another_month(client, client_b, connected):
    await split(client, "Adarsh", "300", "100", on="2026-11-20")
    f = await friend(client_b, "Raman")
    res = await client_b.post(
        f"/v1/friends/{f['id']}/claim", params={"from": "2026-11-01", "to": "2026-11-30"}, json={}
    )
    assert res.json()["claim"]["amount"] == "100.00"
    s = await statement(client, "Adarsh")  # Raman looks at December
    assert s["claim"] == {"amount": "100.00", "utr": None, "by": "them"}


async def test_money_received_matches_a_net_claim(client, client_b, connected):
    await split(client_b, "Raman", "400", "200")  # net: Adarsh owes 400
    await claim(client_b, "Raman")
    out = await received(client, money_in("r1", "Adarsh", "400.00"))
    assert [(m["kind"], m["amount"]) for m in out] == [("claim", "400.00")]


async def test_a_payer_without_a_name_matches_nobody(client, sent):
    await split(client, "Rahul", "300", "150")
    assert await received(client, money_in("r1", "...", "150.00")) == []


async def test_one_person_cannot_be_connected_to_two_of_your_friends(client, client_b, connected):
    await split(client, "Adarsh Raj", "100", "50")
    twin = await friend(client, "Adarsh Raj")
    token = (await client.post(f"/v1/friends/{twin['id']}/invite")).json()["token"]
    res = await client_b.post(f"/v1/invites/{token}/accept", json={})
    assert res.status_code == 409
    assert "already connected" in res.json()["detail"].lower()
    assert (await friend(client, "Adarsh Raj"))["linked"] is False
