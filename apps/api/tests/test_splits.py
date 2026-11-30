"""Split an expense with friends, reuse their names, and get what each one owes."""

from decimal import Decimal

import pytest


@pytest.fixture
def lunch(categories):
    return categories["Food"]["children"]["Lunch"]["id"]


@pytest.fixture
def metro(categories):
    return categories["Travel"]["children"]["Metro"]["id"]


async def add(client, category_id, amount, splits, spent_on="2026-11-30", **extra):
    return await client.post(
        "/v1/expenses",
        json={
            "category_id": category_id,
            "amount": amount,
            "spent_on": spent_on,
            "splits": splits,
            **extra,
        },
    )


# ---------- creating a split expense ----------


async def test_expense_without_splits_has_an_empty_list(client, lunch):
    res = await add(client, lunch, "100", [])
    assert res.status_code == 201
    assert res.json()["splits"] == []


async def test_split_an_expense_with_a_friend(client, lunch):
    res = await add(client, lunch, "300", [{"friend_name": "Rahul", "amount": "150"}])
    assert res.status_code == 201, res.text
    [split] = res.json()["splits"]
    assert split["friend_name"] == "Rahul"
    assert Decimal(split["amount"]) == Decimal("150")
    assert split["friend_id"]


async def test_split_with_several_friends(client, lunch):
    res = await add(
        client,
        lunch,
        "300",
        [{"friend_name": "Rahul", "amount": "100"}, {"friend_name": "Amit", "amount": "100"}],
    )
    assert {s["friend_name"] for s in res.json()["splits"]} == {"Rahul", "Amit"}


async def test_friend_can_owe_the_whole_amount(client, lunch):
    res = await add(client, lunch, "200", [{"friend_name": "Rahul", "amount": "200"}])
    assert res.status_code == 201


async def test_shares_cannot_add_up_to_more_than_the_expense(client, lunch):
    res = await add(
        client,
        lunch,
        "100",
        [{"friend_name": "Rahul", "amount": "60"}, {"friend_name": "Amit", "amount": "50"}],
    )
    assert res.status_code == 422


async def test_same_friend_twice_is_rejected(client, lunch):
    res = await add(
        client,
        lunch,
        "100",
        [{"friend_name": "Rahul", "amount": "20"}, {"friend_name": " rahul ", "amount": "20"}],
    )
    assert res.status_code == 422


@pytest.mark.parametrize(
    "bad", [{"friend_name": "", "amount": "10"}, {"friend_name": "A", "amount": "0"}]
)
async def test_split_needs_a_name_and_a_positive_amount(client, lunch, bad):
    assert (await add(client, lunch, "100", [bad])).status_code == 422


async def test_listed_expenses_include_their_splits(client, lunch):
    await add(client, lunch, "300", [{"friend_name": "Rahul", "amount": "150"}])
    [expense] = (
        await client.get("/v1/expenses", params={"from": "2026-11-01", "to": "2026-11-30"})
    ).json()
    assert [s["friend_name"] for s in expense["splits"]] == ["Rahul"]


async def test_deleting_an_expense_removes_its_splits(client, lunch):
    res = await add(client, lunch, "300", [{"friend_name": "Rahul", "amount": "150"}])
    await client.delete(f"/v1/expenses/{res.json()['id']}")
    [rahul] = (await client.get("/v1/friends")).json()
    statement = (
        await client.get(
            f"/v1/friends/{rahul['id']}/statement",
            params={"from": "2026-11-01", "to": "2026-11-30"},
        )
    ).json()
    assert statement["items"] == []


# ---------- friends are remembered, names stay consistent ----------


async def test_friends_start_empty(client):
    assert (await client.get("/v1/friends")).json() == []


async def test_same_name_in_any_case_or_spacing_is_the_same_friend(client, lunch):
    await add(client, lunch, "100", [{"friend_name": "Rahul Sharma", "amount": "50"}])
    res = await add(client, lunch, "100", [{"friend_name": "  rahul   SHARMA ", "amount": "50"}])
    # Reuses the name as first written
    assert res.json()["splits"][0]["friend_name"] == "Rahul Sharma"
    friends = (await client.get("/v1/friends")).json()
    assert [f["name"] for f in friends] == ["Rahul Sharma"]


async def test_friends_are_listed_by_name(client, lunch):
    for name in ["Rahul", "Amit", "Zoya"]:
        await add(client, lunch, "100", [{"friend_name": name, "amount": "10"}])
    assert [f["name"] for f in (await client.get("/v1/friends")).json()] == [
        "Amit",
        "Rahul",
        "Zoya",
    ]


async def test_friends_are_per_user(client, client_b, lunch):
    await add(client, lunch, "100", [{"friend_name": "Rahul", "amount": "50"}])
    assert (await client_b.get("/v1/friends")).json() == []


# ---------- statement: what a friend owes, ready to send ----------


async def test_statement_lists_what_a_friend_owes_in_a_period(client, lunch, metro):
    await add(
        client,
        lunch,
        "300",
        [{"friend_name": "Rahul", "amount": "150"}],
        "2026-11-05",
        note="Thali",
    )
    await add(client, metro, "80", [{"friend_name": "Rahul", "amount": "40"}], "2026-11-20")
    await add(client, lunch, "100", [{"friend_name": "Amit", "amount": "50"}], "2026-11-20")
    await add(client, lunch, "500", [{"friend_name": "Rahul", "amount": "250"}], "2026-10-31")
    rahul = next(f for f in (await client.get("/v1/friends")).json() if f["name"] == "Rahul")

    res = await client.get(
        f"/v1/friends/{rahul['id']}/statement", params={"from": "2026-11-01", "to": "2026-11-30"}
    )
    assert res.status_code == 200
    body = res.json()
    assert body["friend"]["name"] == "Rahul"
    assert [(i["spent_on"], i["category"]) for i in body["items"]] == [
        ("2026-11-05", "Food › Lunch"),
        ("2026-11-20", "Travel › Metro"),
    ]
    first = body["items"][0]
    assert Decimal(first["total"]) == Decimal("300")
    assert Decimal(first["share"]) == Decimal("150")
    assert first["note"] == "Thali"
    assert Decimal(body["total_share"]) == Decimal("190")


async def test_statement_for_a_single_day(client, lunch):
    await add(client, lunch, "300", [{"friend_name": "Rahul", "amount": "150"}], "2026-11-30")
    await add(client, lunch, "300", [{"friend_name": "Rahul", "amount": "100"}], "2026-11-29")
    [rahul] = (await client.get("/v1/friends")).json()
    body = (
        await client.get(
            f"/v1/friends/{rahul['id']}/statement",
            params={"from": "2026-11-30", "to": "2026-11-30"},
        )
    ).json()
    assert Decimal(body["total_share"]) == Decimal("150")


async def test_statement_of_someone_elses_friend_is_404(client, client_b, lunch):
    await add(client, lunch, "300", [{"friend_name": "Rahul", "amount": "150"}])
    [rahul] = (await client.get("/v1/friends")).json()
    res = await client_b.get(
        f"/v1/friends/{rahul['id']}/statement", params={"from": "2026-11-01", "to": "2026-11-30"}
    )
    assert res.status_code == 404
