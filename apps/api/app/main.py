import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.config import get_settings
from app.db import SessionDep
from app.routers import (
    budgets,
    calendar,
    categories,
    expenses,
    fridge,
    friends,
    habits,
    imports,
    outfit,
    profile,
    protein,
    push,
    quick_log,
)

settings = get_settings()

app = FastAPI(title="Daily Tracker API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(profile.router)
app.include_router(categories.router)
app.include_router(expenses.router)
app.include_router(imports.router)
app.include_router(protein.router)
app.include_router(calendar.router)
app.include_router(quick_log.router)
app.include_router(budgets.router)
app.include_router(fridge.router)
app.include_router(friends.router)
app.include_router(habits.router)
app.include_router(outfit.router)
app.include_router(push.router)


@app.get("/health", tags=["health"])
async def health(session: SessionDep):
    await session.exec(text("SELECT 1"))
    # The host's commit SHA. The deploy pipeline waits for it to match the pushed commit.
    version = os.getenv("APP_VERSION") or os.getenv("VERCEL_GIT_COMMIT_SHA") or "dev"
    return {"status": "ok", "database": "ok", "version": version}
