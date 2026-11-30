import os
from collections.abc import AsyncIterator
from typing import Annotated

from fastapi import Depends
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.pool import NullPool
from sqlmodel.ext.asyncio.session import AsyncSession

from app.config import get_settings

settings = get_settings()


def engine_options(url: str, serverless: bool) -> dict:
    """Connection settings for where the API runs.

    - Long-running server: keep a small pool and check connections before use.
    - Serverless (Vercel): instances freeze between requests, so pooled connections go stale.
      Open one per request; Supabase's pooler keeps the real connections warm.
    - Transaction pooler (port 6543, PgBouncer): prepared statements aren't supported.
    """
    if ":6543" in url:
        return {
            "poolclass": NullPool,
            "connect_args": {"statement_cache_size": 0, "prepared_statement_cache_size": 0},
        }
    if serverless:
        return {"poolclass": NullPool}
    return {"pool_pre_ping": True}


# Vercel sets VERCEL=1 in its functions.
engine = create_async_engine(
    settings.database_url, **engine_options(settings.database_url, bool(os.getenv("VERCEL")))
)
SessionLocal = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)


async def get_session() -> AsyncIterator[AsyncSession]:
    async with SessionLocal() as session:
        yield session


SessionDep = Annotated[AsyncSession, Depends(get_session)]
