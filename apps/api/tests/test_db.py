from sqlalchemy.pool import NullPool

from app.db import engine_options

SESSION = "postgresql+asyncpg://u:p@aws-1-ap-southeast-2.pooler.supabase.com:5432/postgres"
TRANSACTION = "postgresql+asyncpg://u:p@aws-1-ap-southeast-2.pooler.supabase.com:6543/postgres"


def test_long_running_server_keeps_a_connection_pool():
    opts = engine_options(SESSION, serverless=False)
    assert "poolclass" not in opts
    assert opts["pool_pre_ping"] is True


def test_serverless_opens_a_fresh_connection_per_request():
    # A frozen serverless instance can't keep pooled connections alive; the Supabase pooler does it.
    assert engine_options(SESSION, serverless=True)["poolclass"] is NullPool


def test_transaction_pooler_turns_off_prepared_statements():
    opts = engine_options(TRANSACTION, serverless=True)
    assert opts["poolclass"] is NullPool
    assert opts["connect_args"] == {"statement_cache_size": 0, "prepared_statement_cache_size": 0}
