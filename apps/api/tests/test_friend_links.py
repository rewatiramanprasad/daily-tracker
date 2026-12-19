"""Connecting a friend's name to their real account with an invite link.

User A (Raman) splits with "Adarsh" before Adarsh has signed up, then sends an invite.
User B (Adarsh) accepts: both now see the splits between them, in both directions.
"""

from datetime import timedelta
from decimal import Decimal

import pytest
from sqlmodel import select

from app.models import FriendInvite, utcnow

MONTH = {"from": "2026-12-01", "to": "2026-12-31"}


@pytest.fixture
async def names(client, client_b):
    await client.patch("/v1/me", json={"display_name": "Raman", "upi_id": "raman@okaxis"})
    await client_b.patch("/v1/me", json={"display_name": "Adarsh"})


async def first_category(c) -> str:
    return (await c.get("/v1/categories")).json()[0]["children"][0]["id"]


async def split(c, friend: str, total: str, share: str, note: str | None = None):
    res = await c.post(
        "/v1/expenses",
        json={
            "category_id": await first_category(c),
            "amount": total,
            "spent_on": "2026-12-10",
            "note": note,
            "splits": [{"friend_name": friend, "amount": share}],
        },
    )
    assert res.status_code == 201, res.text


async def friend(c, name: str) -> dict:
    return next(f for f in (await c.get("/v1/friends")).json() if f["name"] == name)


async def invite(c, name: str) -> str:
    res = await c.post(f"/v1/friends/{(await friend(c, name))['id']}/invite")
    assert res.status_code == 201, res.text
    return res.json()["token"]


async def statement(c, name: str) -> dict:
    res = await c.get(f"/v1/friends/{(await friend(c, name))['id']}/statement", params=MONTH)
    assert res.status_code == 200, res.text
    return res.json()


async def connect(client, client_b, **body) -> dict:
    token = await invite(client, "Adarsh")
    res = await client_b.post(f"/v1/invites/{token}/accept", json=body)
    assert res.status_code == 200, res.text
    return res.json()


# ---------- invites ----------


async def test_invite_preview_shows_who_invited_you_and_what_you_owe(client, client_b, names):
    await split(client, "Adarsh", "1200", "600", note="Dinner")
    token = await invite(client, "Adarsh")
    assert len(token) >= 32
    res = await client_b.get(f"/v1/invites/{token}")
    assert res.status_code == 200
    assert res.json() == {"inviter_name": "Raman", "friend_name": "Adarsh", "you_owe": "600.00"}


async def test_only_a_hash_of_the_token_is_stored(client, names, session):
    await split(client, "Adarsh", "100", "50")
    token = await invite(client, "Adarsh")
    [row] = (await session.exec(select(FriendInvite))).all()
    assert token not in row.token_hash
    assert len(row.token_hash) == 64


async def test_unknown_used_or_expired_invites_are_rejected(client, client_b, names, session):
    assert (await client_b.get("/v1/invites/nope")).status_code == 404
    await split(client, "Adarsh", "100", "50")
    token = await invite(client, "Adarsh")
    [row] = (await session.exec(select(FriendInvite))).all()
    row.expires_at = utcnow() - timedelta(minutes=1)
    session.add(row)
    await session.commit()
    assert (await client_b.get(f"/v1/invites/{token}")).status_code == 404
    assert (await client_b.post(f"/v1/invites/{token}/accept", json={})).status_code == 404


async def test_an_invite_works_once(client, client_b, names):
    await split(client, "Adarsh", "100", "50")
    token = await invite(client, "Adarsh")
    assert (await client_b.post(f"/v1/invites/{token}/accept", json={})).status_code == 200
    assert (await client_b.post(f"/v1/invites/{token}/accept", json={})).status_code == 404


async def test_a_new_invite_replaces_the_old_one(client, client_b, names):
    await split(client, "Adarsh", "100", "50")
    old = await invite(client, "Adarsh")
    new = await invite(client, "Adarsh")
    assert (await client_b.get(f"/v1/invites/{old}")).status_code == 404
    assert (await client_b.get(f"/v1/invites/{new}")).status_code == 200


async def test_you_cannot_accept_your_own_invite(client, names):
    await split(client, "Adarsh", "100", "50")
    token = await invite(client, "Adarsh")
    res = await client.post(f"/v1/invites/{token}/accept", json={})
    assert res.status_code == 409


async def test_cannot_invite_someone_elses_friend(client, client_b, names):
    await split(client, "Adarsh", "100", "50")
    adarsh = await friend(client, "Adarsh")
    assert (await client_b.post(f"/v1/friends/{adarsh['id']}/invite")).status_code == 404


# ---------- after connecting ----------


async def test_accepting_links_both_sides(client, client_b, names):
    await split(client, "Adarsh", "1200", "600")
    mine = await connect(client, client_b)
    assert mine["name"] == "Raman"
    assert mine["linked"] is True
    assert Decimal(mine["i_owe"]) == Decimal("600")
    assert (await friend(client, "Adarsh"))["linked"] is True
    # Inviting an already-connected friend makes no sense.
    adarsh = await friend(client, "Adarsh")
    assert (await client.post(f"/v1/friends/{adarsh['id']}/invite")).status_code == 409


async def test_the_invited_friend_sees_what_they_owe(client, client_b, names):
    await split(client, "Adarsh", "1200", "600", note="Dinner")
    await connect(client, client_b)
    s = await statement(client_b, "Raman")
    [item] = s["items"]
    assert item["direction"] == "i_owe"
    assert item["note"] == "Dinner"
    assert Decimal(item["share"]) == Decimal("600")
    assert Decimal(item["total"]) == Decimal("1200")
    assert Decimal(s["i_owe"]) == Decimal("600")
    assert Decimal(s["net"]) == Decimal("-600")  # negative: I owe them
    assert s["linked"] is True
    assert s["pay_to"] == {"name": "Raman", "upi_id": "raman@okaxis", "upi_mobile": None}


async def test_splits_go_both_ways_with_a_net_balance(client, client_b, names):
    await split(client, "Adarsh", "1200", "600")
    await connect(client, client_b)
    await split(client_b, "Raman", "400", "200", note="Auto")  # Adarsh paid for Raman

    raman_view = await statement(client, "Adarsh")
    assert sorted(i["direction"] for i in raman_view["items"]) == ["i_owe", "they_owe"]
    assert Decimal(raman_view["total_share"]) == Decimal("600")
    assert Decimal(raman_view["i_owe"]) == Decimal("200")
    assert Decimal(raman_view["net"]) == Decimal("400")

    adarsh_list = await friend(client_b, "Raman")
    assert Decimal(adarsh_list["owes"]) == Decimal("200")
    assert Decimal(adarsh_list["i_owe"]) == Decimal("600")


async def test_only_the_payer_can_mark_a_share_paid(client, client_b, names):
    await split(client, "Adarsh", "1200", "600")
    await connect(client, client_b)
    [item] = (await statement(client_b, "Raman"))["items"]
    res = await client_b.put(f"/v1/splits/{item['split_id']}/paid", json={"paid": True})
    assert res.status_code == 404
    # Raman marks it paid; Adarsh sees it settled.
    [mine] = (await statement(client, "Adarsh"))["items"]
    await client.put(f"/v1/splits/{mine['split_id']}/paid", json={"paid": True})
    s = await statement(client_b, "Raman")
    assert s["items"][0]["paid"] is True
    assert Decimal(s["i_owe"]) == Decimal("0")


async def test_settle_up_only_settles_your_own_side(client, client_b, names):
    await split(client, "Adarsh", "1200", "600")
    await connect(client, client_b)
    await split(client_b, "Raman", "400", "200")
    adarsh = await friend(client, "Adarsh")
    res = await client.post(f"/v1/friends/{adarsh['id']}/settle", params=MONTH)
    assert Decimal(res.json()["total_share"]) == Decimal("0")
    assert Decimal(res.json()["i_owe"]) == Decimal("200")  # still owed to Adarsh


async def test_accept_can_reuse_a_friend_you_already_had(client, client_b, names):
    await split(client, "Adarsh", "1200", "600")
    await split(client_b, "Raman bhai", "300", "150")  # Adarsh tracked Raman himself
    bhai = await friend(client_b, "Raman bhai")
    mine = await connect(client, client_b, friend_id=bhai["id"])
    assert mine["id"] == bhai["id"]
    names_b = [f["name"] for f in (await client_b.get("/v1/friends")).json()]
    assert names_b == ["Raman bhai"]
    raman_view = await statement(client, "Adarsh")
    assert Decimal(raman_view["i_owe"]) == Decimal("150")  # his old split shows up for Raman


async def test_cannot_reuse_someone_elses_friend_when_accepting(client, client_b, names):
    await split(client, "Adarsh", "1200", "600")
    token = await invite(client, "Adarsh")
    adarsh = await friend(client, "Adarsh")  # A's row, not B's
    res = await client_b.post(f"/v1/invites/{token}/accept", json={"friend_id": adarsh["id"]})
    assert res.status_code == 404


async def test_people_who_are_not_connected_see_nothing_of_each_other(client, client_b, names):
    await split(client, "Adarsh", "1200", "600")
    await split(client_b, "Raman", "400", "200")
    assert (await friend(client, "Adarsh"))["linked"] is False
    s = await statement(client, "Adarsh")
    assert [i["direction"] for i in s["items"]] == ["they_owe"]
    assert s["pay_to"] is None
    assert Decimal(s["i_owe"]) == Decimal("0")


async def test_disconnecting_unlinks_both_sides_and_keeps_history(client, client_b, names):
    await split(client, "Adarsh", "1200", "600")
    await connect(client, client_b)
    raman = await friend(client_b, "Raman")
    res = await client_b.delete(f"/v1/friends/{raman['id']}/link")
    assert res.status_code == 204
    assert (await friend(client, "Adarsh"))["linked"] is False
    assert (await friend(client_b, "Raman"))["linked"] is False
    assert (await statement(client_b, "Raman"))["items"] == []
    assert len((await statement(client, "Adarsh"))["items"]) == 1
