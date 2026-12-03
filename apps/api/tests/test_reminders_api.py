"""Push subscriptions, reminder settings and the hourly reminder run."""

import pytest

from app.config import Settings, get_settings
from app.main import app
from app.push import get_sender

TODAY = "2026-11-30"
SUB = {
    "endpoint": "https://fcm.googleapis.com/fcm/send/abc123",
    "keys": {"p256dh": "BPublicKeyOfTheBrowser", "auth": "authsecret"},
}
CRON = {"x-cron-secret": "s3cret"}


@pytest.fixture
def sent(_app):
    """Fake Web Push: records what would be sent; endpoints containing 'gone' are expired."""
    calls: list[tuple[str, dict]] = []

    async def fake(sub, payload: dict) -> bool:
        calls.append((sub.endpoint, payload))
        return "gone" not in sub.endpoint

    _app.dependency_overrides[get_sender] = lambda: fake
    _app.dependency_overrides[get_settings] = lambda: Settings(
        cron_secret="s3cret", vapid_public_key="BPub", vapid_private_key="priv"
    )
    yield calls


async def subscribe(client, endpoint=SUB["endpoint"]):
    res = await client.post("/v1/push/subscriptions", json={**SUB, "endpoint": endpoint})
    assert res.status_code == 201, res.text


async def water(client, count: int, target: int = 8):
    res = await client.post(
        "/v1/habits", json={"name": "Water", "target": target, "unit": "glasses"}
    )
    habit = res.json()
    if count:
        await client.put(f"/v1/habits/{habit['id']}/days/{TODAY}", json={"count": count})


async def run(client, hour: int, secret=CRON):
    return await client.post(
        "/v1/reminders/run", params={"hour": hour, "date": TODAY}, headers=secret
    )


# ---------- settings and subscriptions ----------


async def test_reminders_are_off_until_switched_on(client):
    me = (await client.get("/v1/me")).json()
    assert me["remind_water"] is False
    assert me["remind_meals"] is False
    res = await client.patch("/v1/me", json={"remind_water": True})
    assert res.json()["remind_water"] is True


async def test_public_key_is_published(client, sent):
    assert (await client.get("/v1/push/key")).json() == {"public_key": "BPub"}


async def test_subscribing_twice_keeps_one_row(client, sent):
    await subscribe(client)
    await subscribe(client)
    res = await client.post("/v1/push/test")
    assert res.json() == {"sent": 1}
    assert sent[0][1]["title"] == "🔔 Reminders are on"


async def test_rejects_non_https_endpoints(client):
    res = await client.post(
        "/v1/push/subscriptions", json={**SUB, "endpoint": "http://evil.test/x"}
    )
    assert res.status_code == 422


async def test_unsubscribe(client, sent):
    await subscribe(client)
    res = await client.request(
        "DELETE", "/v1/push/subscriptions", json={"endpoint": SUB["endpoint"]}
    )
    assert res.status_code == 204
    assert (await client.post("/v1/push/test")).json() == {"sent": 0}


async def test_a_phone_moves_to_whoever_subscribes_last(client, client_b, sent):
    await subscribe(client)
    await subscribe(client_b)
    assert (await client.post("/v1/push/test")).json() == {"sent": 0}
    assert (await client_b.post("/v1/push/test")).json() == {"sent": 1}


# ---------- the hourly run ----------


async def test_run_needs_the_cron_secret(client, sent):
    assert (await run(client, 13, secret={})).status_code == 403
    assert (await run(client, 13, secret={"x-cron-secret": "nope"})).status_code == 403


async def test_run_is_off_when_no_secret_is_configured(client):
    app.dependency_overrides[get_settings] = lambda: Settings(cron_secret="")
    assert (await run(client, 13, secret={"x-cron-secret": ""})).status_code == 403


async def test_sends_water_reminder_to_users_behind_on_water(client, sent):
    await client.patch("/v1/me", json={"remind_water": True})
    await water(client, count=5)
    await subscribe(client)
    res = await run(client, 13)
    assert res.status_code == 200
    assert res.json() == {"users": 1, "sent": 1, "removed": 0}
    endpoint, payload = sent[0]
    assert endpoint == SUB["endpoint"]
    assert payload == {
        "title": "💧 Time for water",
        "body": "5 of 8 glasses so far. Have one now!",
        "url": "/habits",
        "tag": "water",
    }


async def test_nothing_when_switched_off_or_not_due(client, sent):
    await water(client, count=5)
    await subscribe(client)
    assert (await run(client, 13)).json()["sent"] == 0  # reminders off
    await client.patch("/v1/me", json={"remind_water": True})
    assert (await run(client, 11)).json()["sent"] == 0  # not a reminder hour


async def test_meal_reminder_uses_the_protein_target(client, sent):
    await client.patch("/v1/me", json={"remind_meals": True, "weight_kg": 70})
    await subscribe(client)
    await run(client, 21)
    assert sent[0][1]["title"] == "🌙 Log your dinner"
    assert sent[0][1]["body"] == "Nothing logged yet today. Your target is 70 g."


async def test_expired_subscriptions_are_removed(client, sent):
    await client.patch("/v1/me", json={"remind_water": True})
    await water(client, count=1)
    await subscribe(client, "https://push.example/gone-1")
    await subscribe(client)
    assert (await run(client, 10)).json() == {"users": 1, "sent": 1, "removed": 1}
    assert (await client.post("/v1/push/test")).json() == {"sent": 1}
