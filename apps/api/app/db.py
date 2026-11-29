from collections.abc import AsyncIterator
from typing import Annotated

from fastapi import Depends
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.pool import NullPool
from sqlmodel.ext.asyncio.session import AsyncSession

from app.config import get_settings

settings = get_settings()

engine_kwargs: dict = {"pool_pre_ping": True}
if ":6543" in settings.database_url:
    # Supabase transaction-mode pooler (PgBouncer): no prepared statements, no client pool.
    engine_kwargs = {
        "poolclass": NullPool,
        "connect_args": {"statement_cache_size": 0, "prepared_statement_cache_size": 0},
    }

engine = create_async_engine(settings.database_url, **engine_kwargs)
SessionLocal = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)


async def get_session() -> AsyncIterator[AsyncSession]:
    async with SessionLocal() as session:
        yield session


SessionDep = Annotated[AsyncSession, Depends(get_session)]
