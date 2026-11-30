import pytest


@pytest.fixture(autouse=True)
def no_host_env(monkeypatch):
    for name in ("APP_VERSION", "VERCEL_GIT_COMMIT_SHA"):
        monkeypatch.delenv(name, raising=False)


async def test_health_checks_database(client):
    res = await client.get("/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["database"] == "ok"


async def test_health_reports_the_deployed_commit(client, monkeypatch):
    # The deploy pipeline sets APP_VERSION to the commit and waits until /health shows it.
    monkeypatch.setenv("APP_VERSION", "abc1234")
    monkeypatch.setenv("VERCEL_GIT_COMMIT_SHA", "older")
    assert (await client.get("/health")).json()["version"] == "abc1234"


async def test_health_falls_back_to_the_vercel_git_commit(client, monkeypatch):
    # Deploys from Vercel's own Git integration don't go through the pipeline.
    monkeypatch.setenv("VERCEL_GIT_COMMIT_SHA", "def5678")
    assert (await client.get("/health")).json()["version"] == "def5678"


async def test_health_version_is_dev_locally(client):
    assert (await client.get("/health")).json()["version"] == "dev"
