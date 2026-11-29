import uuid

import pytest
from fastapi import Request
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.pool import StaticPool
from sqlmodel import SQLModel
from sqlmodel.ext.asyncio.session import AsyncSession

from app.auth import AuthUser, get_current_user
from app.db import get_session
from app.main import app

USERS = {
    "a": AuthUser(id=uuid.UUID(int=1), email="a@test.dev"),
    "b": AuthUser(id=uuid.UUID(int=2), email="b@test.dev"),
}


@pytest.fixture
async def engine():
    engine = create_async_engine(
        "sqlite+aiosqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False}
    )
    async with engine.begin() as conn:
        await conn.run_sync(SQLModel.metadata.create_all)
    yield engine
    await engine.dispose()


@pytest.fixture
async def _app(engine):
    maker = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

    async def override_session():
        async with maker() as s:
            yield s

    async def fake_user(request: Request) -> AuthUser:
        return USERS[request.headers.get("x-test-user", "a")]

    app.dependency_overrides[get_session] = override_session
    app.dependency_overrides[get_current_user] = fake_user
    yield app
    app.dependency_overrides.clear()


def _client(application, user_key: str) -> AsyncClient:
    return AsyncClient(
        transport=ASGITransport(app=application),
        base_url="http://test",
        headers={"x-test-user": user_key},
    )


@pytest.fixture
async def client(_app):
    async with _client(_app, "a") as c:
        yield c


@pytest.fixture
async def client_b(_app):
    async with _client(_app, "b") as c:
        yield c


@pytest.fixture
async def categories(client) -> dict[str, dict]:
    """Category tree of user A keyed by name, e.g. categories["Food"]["children"]["Lunch"]."""
    res = await client.get("/v1/categories")
    assert res.status_code == 200
    return {
        top["name"]: {**top, "children": {c["name"]: c for c in top["children"]}}
        for top in res.json()
    }
