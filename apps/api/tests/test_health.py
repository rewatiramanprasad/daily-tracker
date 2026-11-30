async def test_health_checks_database(client):
    res = await client.get("/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["database"] == "ok"


async def test_health_reports_the_deployed_commit(client, monkeypatch):
    # Render sets RENDER_GIT_COMMIT; the deploy pipeline waits until it matches the pushed commit.
    monkeypatch.setenv("RENDER_GIT_COMMIT", "abc1234")
    assert (await client.get("/health")).json()["version"] == "abc1234"


async def test_health_version_is_dev_locally(client, monkeypatch):
    monkeypatch.delenv("RENDER_GIT_COMMIT", raising=False)
    assert (await client.get("/health")).json()["version"] == "dev"
