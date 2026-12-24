from contextlib import asynccontextmanager
from datetime import datetime
import logging
from typing import Literal

from fastapi import FastAPI, HTTPException, Query
import psycopg
from pydantic import BaseModel
import requests

from api import fetch_all_matches
from database import ensure_schema
from heroes import sync_heroes_if_stale
from load import load_matches
from queries import (
    get_hero_performance,
    get_player_insights,
    get_player_summary,
    get_sync_status,
    get_weekly_trends,
)

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    try:
        ensure_schema()
    except (RuntimeError, psycopg.Error) as exc:
        logger.warning("Skipping schema initialization on startup: %s", exc)
    yield


app = FastAPI(title="Dota Analytics API", lifespan=lifespan)


class BestHeroResponse(BaseModel):
    hero_id: int
    hero_name: str
    hero_image: str | None
    matches_played: int
    wins: int
    win_rate: float


class PlayerSummaryResponse(BaseModel):
    account_id: int
    total_matches: int
    win_rate: float
    avg_duration_seconds: int | None
    weekly_matches: int
    weekly_win_rate: float
    stored_matches: int
    last_synced_at: datetime | None
    best_hero: BestHeroResponse | None


class TrendPointResponse(BaseModel):
    week_start: str
    matches_played: int
    wins: int
    losses: int
    win_rate: float


class TrendsResponse(BaseModel):
    account_id: int
    days: int
    points: list[TrendPointResponse]


class HeroStatResponse(BaseModel):
    hero_id: int
    hero_name: str
    hero_image: str | None
    primary_attr: str | None
    matches_played: int
    wins: int
    losses: int
    win_rate: float
    qualified: bool


class HeroesResponse(BaseModel):
    account_id: int
    window_days: int | None
    min_matches: int
    heroes: list[HeroStatResponse]


class InsightItemResponse(BaseModel):
    key: str
    title: str
    text: str
    sample_size: int
    win_rate: float
    tone: Literal["win", "loss", "neutral"]


class InsightsResponse(BaseModel):
    account_id: int
    days: int
    insights: list[InsightItemResponse]


class SyncResponse(BaseModel):
    account_id: int
    fetched_matches: int
    inserted_matches: int
    stored_matches: int
    last_synced_at: datetime


def _raise_upstream_error(exc: Exception) -> None:
    if isinstance(exc, requests.Timeout):
        raise HTTPException(
            status_code=504,
            detail="OpenDota API timed out while syncing player matches.",
        ) from exc

    if isinstance(exc, requests.HTTPError):
        status = exc.response.status_code if exc.response is not None else 502
        if status == 429:
            raise HTTPException(
                status_code=429,
                detail="OpenDota rate limit reached. Wait a moment and try again.",
            ) from exc
        if status == 404:
            raise HTTPException(
                status_code=404,
                detail="Dota 2 account was not found on OpenDota.",
            ) from exc
        raise HTTPException(
            status_code=502,
            detail=f"OpenDota API returned HTTP {status}.",
        ) from exc

    if isinstance(exc, requests.RequestException):
        raise HTTPException(
            status_code=502,
            detail="Failed to reach the OpenDota API.",
        ) from exc

    if isinstance(exc, (RuntimeError, psycopg.Error)):
        raise HTTPException(
            status_code=503,
            detail=f"PostgreSQL database is unavailable: {exc}",
        ) from exc

    raise exc


def _sync_account(account_id: int, days: int = 90) -> dict:
    try:
        ensure_schema()
        sync_heroes_if_stale()
        matches = fetch_all_matches(account_id, days=days)
        result = load_matches(account_id, matches, window_days=days)
        return {"account_id": account_id, **result}
    except Exception as exc:
        _raise_upstream_error(exc)


def _ensure_player_synced(account_id: int) -> None:
    try:
        ensure_schema()
        status = get_sync_status(account_id)
    except Exception as exc:
        _raise_upstream_error(exc)

    if status is None:
        _sync_account(account_id, days=90)
    else:
        try:
            sync_heroes_if_stale()
        except Exception as exc:
            logger.warning("Hero metadata refresh skipped: %s", exc)


@app.get("/health")
def health_check():
    return {"status": "ok"}


@app.post("/api/players/{account_id}/sync", response_model=SyncResponse)
def sync_player(
    account_id: int,
    days: int = Query(default=90, ge=7, le=365),
):
    return _sync_account(account_id, days=days)


@app.get("/api/players/{account_id}/summary", response_model=PlayerSummaryResponse)
def player_summary(account_id: int):
    _ensure_player_synced(account_id)
    try:
        return get_player_summary(account_id)
    except Exception as exc:
        _raise_upstream_error(exc)


@app.get("/api/players/{account_id}/trends", response_model=TrendsResponse)
def player_trends(
    account_id: int,
    days: int = Query(default=90, ge=7, le=365),
):
    _ensure_player_synced(account_id)
    try:
        points = get_weekly_trends(account_id, days=days)
        return {"account_id": account_id, "days": days, "points": points}
    except Exception as exc:
        _raise_upstream_error(exc)


@app.get("/api/players/{account_id}/heroes", response_model=HeroesResponse)
def player_heroes(
    account_id: int,
    days: int | None = Query(default=7, ge=1, le=365),
    min_matches: int = Query(default=3, ge=1, le=50),
    limit: int | None = Query(default=None, ge=1, le=200),
):
    _ensure_player_synced(account_id)
    try:
        heroes = get_hero_performance(
            account_id,
            days=days,
            min_matches=min_matches,
            limit=limit,
        )
        return {
            "account_id": account_id,
            "window_days": days,
            "min_matches": min_matches,
            "heroes": heroes,
        }
    except Exception as exc:
        _raise_upstream_error(exc)


@app.get("/api/players/{account_id}/insights", response_model=InsightsResponse)
def player_insights(
    account_id: int,
    days: int = Query(default=90, ge=7, le=365),
):
    _ensure_player_synced(account_id)
    try:
        insights = get_player_insights(account_id, days=days)
        return {"account_id": account_id, "days": days, "insights": insights}
    except Exception as exc:
        _raise_upstream_error(exc)
