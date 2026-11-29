"""Exercises the real Supabase JWT check (HS256 legacy-secret mode)."""

import time
import uuid

import jwt
import pytest
from httpx import ASGITransport, AsyncClient

import app.auth as auth
from app.config import Settings
from app.db import get_session
from app.main import app

SECRET = "test-secret-at-least-32-bytes-long!!"
USER_ID = uuid.uuid4()


def token(**overrides) -> str:
    claims = {
        "sub": str(USER_ID),
        "email": "real@test.dev",
        "aud": "authenticated",
        "exp": int(time.time()) + 3600,
    } | overrides
    return jwt.encode(claims, SECRET, algorithm="HS256")


@pytest.fixture
async def real_auth_client(engine, monkeypatch):
    from sqlalchemy.ext.asyncio import async_sessionmaker
    from sqlmodel.ext.asyncio.session import AsyncSession

    monkeypatch.setattr(auth, "get_settings", lambda: Settings(supabase_jwt_secret=SECRET))
    maker = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

    async def override_session():
        async with maker() as s:
            yield s

    app.dependency_overrides[get_session] = override_session
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        yield c
    app.dependency_overrides.clear()


async def test_valid_token_is_accepted(real_auth_client):
    res = await real_auth_client.get("/v1/me", headers={"Authorization": f"Bearer {token()}"})
    assert res.status_code == 200
    assert res.json()["id"] == str(USER_ID)
    assert res.json()["email"] == "real@test.dev"


async def test_missing_token_is_401(real_auth_client):
    assert (await real_auth_client.get("/v1/me")).status_code == 401


@pytest.mark.parametrize(
    "bad",
    [
        token(exp=int(time.time()) - 10),  # expired
        token(aud="anon"),  # wrong audience
        jwt.encode({"sub": str(USER_ID), "aud": "authenticated"}, "x" * 32, algorithm="HS256"),
        "not-a-jwt",
    ],
    ids=["expired", "wrong-audience", "wrong-signature", "garbage"],
)
async def test_bad_tokens_are_401(real_auth_client, bad):
    res = await real_auth_client.get("/v1/me", headers={"Authorization": f"Bearer {bad}"})
    assert res.status_code == 401
