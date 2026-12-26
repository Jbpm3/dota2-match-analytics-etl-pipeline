from contextlib import asynccontextmanager
from datetime import date, datetime
import logging
import os
from pathlib import Path
import sys
import threading
from typing import Annotated, Literal
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

_SRC_DIR = str(Path(__file__).resolve().parent)
if _SRC_DIR not in sys.path:
    sys.path.insert(0, _SRC_DIR)

from fastapi import FastAPI, HTTPException, Path, Query
from fastapi.middleware.cors import CORSMiddleware
import psycopg
from pydantic import BaseModel
import requests

from api import fetch_all_matches, fetch_player_profile, search_players
from database import close_pool, ensure_schema, get_connection
from heroes import sync_heroes_if_stale
from load import load_matches, upsert_player_profile
from queries import (
    get_hero_performance,
    get_player_insights,
    get_player_insights_breakdown,
    get_player_matches,
    get_player_summary,
    get_sync_status,
    get_weekly_trends,
    is_player_profile_stale,
)

logger = logging.getLogger(__name__)
AccountIdPath = Annotated[int, Path(gt=0, le=4_294_967_295)]
QueueMode = Literal["all", "ranked", "unranked", "turbo"]
MatchResultFilter = Literal["all", "win", "loss"]
MatchSideFilter = Literal["all", "radiant", "dire"]
MatchPartyFilter = Literal["all", "solo", "party"]
MatchSortMetric = Literal["date", "duration", "kills", "deaths", "assists", "kda"]
SortDirection = Literal["asc", "desc"]
HeroSortMetric = Literal[
    "win_rate",
    "matches",
    "net_wins",
    "kda",
    "kills",
    "low_deaths",
    "recent",
]


_sync_locks: dict[int, threading.Lock] = {}
_sync_locks_guard = threading.Lock()


def _get_account_lock(account_id: int) -> threading.Lock:
    with _sync_locks_guard:
        lock = _sync_locks.get(account_id)
        if lock is None:
            lock = threading.Lock()
            _sync_locks[account_id] = lock
        return lock


@asynccontextmanager
async def lifespan(_app: FastAPI):
    try:
        ensure_schema()
    except (RuntimeError, psycopg.Error) as exc:
        logger.warning("Skipping schema initialization on startup: %s", exc)
    yield
    close_pool()


app = FastAPI(title="Dota Analytics API", lifespan=lifespan)

_cors_origins = [
    origin.strip()
    for origin in os.getenv(
        "CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
    ).split(",")
    if origin.strip()
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


class PlayerProfileResponse(BaseModel):
    persona_name: str | None
    avatar_url: str | None
    profile_url: str | None
    rank_tier: int | None
    leaderboard_rank: int | None
    estimated_mmr: int | None


class BestHeroResponse(BaseModel):
    hero_id: int
    hero_name: str
    hero_image: str | None
    matches_played: int
    wins: int
    win_rate: float


class PlayerSummaryResponse(BaseModel):
    account_id: int
    mode: QueueMode
    total_matches: int
    recent_wins: int
    win_rate: float
    avg_duration_seconds: int | None
    weekly_matches: int
    weekly_win_rate: float
    stored_matches: int
    last_match_played_at: datetime | None
    last_synced_at: datetime | None
    profile: PlayerProfileResponse | None
    best_hero: BestHeroResponse | None


class TrendPointResponse(BaseModel):
    week_start: str
    matches_played: int
    wins: int
    losses: int
    win_rate: float


class TrendsResponse(BaseModel):
    account_id: int
    mode: QueueMode
    days: int
    granularity: Literal["day", "week"]
    points: list[TrendPointResponse]


class HeroStatResponse(BaseModel):
    hero_id: int
    hero_name: str
    hero_image: str | None
    primary_attr: str | None
    matches_played: int
    wins: int
    losses: int
    net_wins: int
    win_rate: float
    qualified: bool
    avg_kills: float | None = None
    avg_deaths: float | None = None
    avg_assists: float | None = None
    avg_kda: float | None = None
    last_played_at: datetime | None = None


class HeroesResponse(BaseModel):
    account_id: int
    mode: QueueMode
    window_days: int | None
    sort_by: HeroSortMetric
    min_matches: int
    heroes: list[HeroStatResponse]


class PaceBucketResponse(BaseModel):
    label: str
    matches_played: int
    wins: int
    losses: int
    win_rate: float


class InsightItemResponse(BaseModel):
    key: str
    title: str
    text: str
    sample_size: int
    win_rate: float
    tone: Literal["win", "loss", "neutral"]
    buckets: list[PaceBucketResponse] | None = None


class MatchItemResponse(BaseModel):
    match_id: int
    hero_id: int
    hero_name: str
    hero_image: str | None
    primary_attr: str | None
    player_slot: int
    side: Literal["radiant", "dire"]
    is_win: bool
    result: Literal["win", "loss"]
    start_time: int
    played_at: datetime
    duration_seconds: int | None
    lobby_type: int | None
    game_mode: int | None
    mode_label: str
    party_size: int | None
    is_party: bool | None
    kills: int | None
    deaths: int | None
    assists: int | None
    kda: float | None


class MatchesResponse(BaseModel):
    account_id: int
    mode: QueueMode
    result: MatchResultFilter
    side: MatchSideFilter
    party: MatchPartyFilter
    hero_id: int | None
    window_days: int | None
    sort_by: MatchSortMetric
    sort_dir: SortDirection
    limit: int
    offset: int
    total: int
    matches: list[MatchItemResponse]


class InsightsResponse(BaseModel):
    account_id: int
    mode: QueueMode
    days: int
    insights: list[InsightItemResponse]


class InsightsSummaryResponse(BaseModel):
    total_matches: int
    wins: int
    losses: int
    win_rate: float


class ActivityDayResponse(BaseModel):
    date: str
    matches_played: int
    wins: int
    losses: int
    win_rate: float | None


class TimeOfDayBucketResponse(BaseModel):
    key: Literal["morning", "afternoon", "evening", "late_night"]
    label: str
    hours_label: str
    matches_played: int
    wins: int
    losses: int
    win_rate: float | None


class GamePaceSplitResponse(BaseModel):
    key: Literal["fast", "mid", "late"]
    label: str
    matches_played: int
    wins: int
    losses: int
    win_rate: float | None
    avg_duration_seconds: int | None


class SplitStatResponse(BaseModel):
    key: str
    label: str
    matches_played: int
    wins: int
    losses: int
    win_rate: float | None


class PartySplitResponse(BaseModel):
    solo: SplitStatResponse
    party: SplitStatResponse
    unknown_matches: int


class LobbySplitsResponse(BaseModel):
    side: list[SplitStatResponse]
    party: PartySplitResponse
    modes: list[SplitStatResponse]


class InsightHeroItemResponse(BaseModel):
    hero_id: int
    hero_name: str
    hero_image: str | None
    primary_attr: str | None
    matches_played: int
    wins: int
    losses: int
    net_wins: int
    win_rate: float


class HeroPoolInsightsResponse(BaseModel):
    climbers: list[InsightHeroItemResponse]
    traps: list[InsightHeroItemResponse]


class InsightsBreakdownResponse(BaseModel):
    account_id: int
    mode: QueueMode
    window_days: int | None
    tz: str
    summary: InsightsSummaryResponse
    activity_calendar: list[ActivityDayResponse]
    time_of_day: list[TimeOfDayBucketResponse]
    game_pace: list[GamePaceSplitResponse]
    lobby_splits: LobbySplitsResponse
    streak_outcomes: list[SplitStatResponse]
    hero_pool: HeroPoolInsightsResponse


class SyncResponse(BaseModel):
    account_id: int
    fetched_matches: int
    inserted_matches: int
    stored_matches: int
    last_synced_at: datetime


class PlayerSearchResultResponse(BaseModel):
    account_id: int
    persona_name: str
    avatar_url: str | None = None
    last_match_time: str | None = None
    similarity: float | None = None


class PlayerSearchResponse(BaseModel):
    query: str
    results: list[PlayerSearchResultResponse]


def _raise_upstream_error(exc: Exception) -> None:
    if isinstance(exc, requests.Timeout):
        raise HTTPException(
            status_code=504,
            detail="OpenDota API request timed out. Wait a moment and retry, or enter a numeric Friend ID.",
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
        logger.error("PostgreSQL database error: %s", exc)
        raise HTTPException(
            status_code=503,
            detail="PostgreSQL database is unavailable. Check server logs.",
        ) from exc

    raise exc


def _refresh_profile_best_effort(account_id: int) -> None:
    try:
        profile = fetch_player_profile(account_id)
        upsert_player_profile(account_id, profile)
    except Exception as exc:
        logger.warning("Player profile refresh skipped for %s: %s", account_id, exc)


def _sync_account(account_id: int, days: int = 90) -> dict:
    try:
        ensure_schema()
        sync_heroes_if_stale()
        matches = fetch_all_matches(account_id, days=days)
        result = load_matches(account_id, matches, window_days=days)
        _refresh_profile_best_effort(account_id)
        return {"account_id": account_id, **result}
    except Exception as exc:
        _raise_upstream_error(exc)


def _ensure_player_synced(account_id: int) -> None:
    lock = _get_account_lock(account_id)
    with lock:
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
            if is_player_profile_stale(account_id):
                _refresh_profile_best_effort(account_id)


@app.get("/health")
def health_check():
    return {"status": "ok"}


@app.get("/health/ready")
def readiness_check():
    try:
        ensure_schema()
        with get_connection() as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT 1")
                cur.fetchone()
        return {"status": "ready"}
    except Exception as exc:
        _raise_upstream_error(exc)


@app.get("/api/players/search", response_model=PlayerSearchResponse)
def search_player_profiles(
    q: str = Query(..., min_length=2, max_length=64),
    limit: int = Query(default=8, ge=1, le=20),
):
    cleaned = q.strip()
    if len(cleaned) < 2:
        raise HTTPException(
            status_code=422,
            detail="Enter at least 2 characters to search by player name.",
        )
    try:
        results = search_players(cleaned, limit=limit)
        return {"query": cleaned, "results": results}
    except Exception as exc:
        _raise_upstream_error(exc)


@app.post("/api/players/{account_id}/sync", response_model=SyncResponse)
def sync_player(
    account_id: AccountIdPath,
    days: int = Query(default=90, ge=7, le=365),
):
    with _get_account_lock(account_id):
        return _sync_account(account_id, days=days)


@app.get("/api/players/{account_id}/summary", response_model=PlayerSummaryResponse)
def player_summary(
    account_id: AccountIdPath,
    mode: QueueMode = Query(default="all"),
):
    _ensure_player_synced(account_id)
    try:
        return get_player_summary(account_id, mode=mode)
    except Exception as exc:
        _raise_upstream_error(exc)


@app.get("/api/players/{account_id}/trends", response_model=TrendsResponse)
def player_trends(
    account_id: AccountIdPath,
    days: int = Query(default=90, ge=1, le=365),
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    mode: QueueMode = Query(default="all"),
):
    if (start_date is None) != (end_date is None):
        raise HTTPException(
            status_code=422,
            detail="Both start_date and end_date are required for a custom date range.",
        )
    if start_date is not None and end_date is not None and start_date > end_date:
        raise HTTPException(
            status_code=422,
            detail="start_date must be on or before end_date.",
        )

    _ensure_player_synced(account_id)
    try:
        granularity, effective_days, points = get_weekly_trends(
            account_id,
            days=days,
            start_date=start_date,
            end_date=end_date,
            mode=mode,
        )
        return {
            "account_id": account_id,
            "mode": mode,
            "days": effective_days,
            "granularity": granularity,
            "points": points,
        }
    except Exception as exc:
        _raise_upstream_error(exc)


@app.get("/api/players/{account_id}/heroes", response_model=HeroesResponse)
def player_heroes(
    account_id: AccountIdPath,
    days: int | None = Query(default=7, ge=1, le=365),
    all_time: bool = Query(default=False),
    min_matches: int = Query(default=3, ge=1, le=50),
    limit: int | None = Query(default=None, ge=1, le=200),
    mode: QueueMode = Query(default="all"),
    sort_by: HeroSortMetric = Query(default="win_rate"),
):
    effective_days = None if all_time else days
    _ensure_player_synced(account_id)
    try:
        heroes = get_hero_performance(
            account_id,
            days=effective_days,
            min_matches=min_matches,
            limit=limit,
            mode=mode,
            sort_by=sort_by,
        )
        return {
            "account_id": account_id,
            "mode": mode,
            "window_days": effective_days,
            "sort_by": sort_by,
            "min_matches": min_matches,
            "heroes": heroes,
        }
    except Exception as exc:
        _raise_upstream_error(exc)


@app.get("/api/players/{account_id}/matches", response_model=MatchesResponse)
def player_matches(
    account_id: AccountIdPath,
    mode: QueueMode = Query(default="all"),
    result: MatchResultFilter = Query(default="all"),
    side: MatchSideFilter = Query(default="all"),
    party: MatchPartyFilter = Query(default="all"),
    hero_id: int | None = Query(default=None, gt=0),
    days: int | None = Query(default=90, ge=1, le=365),
    all_time: bool = Query(default=False),
    sort_by: MatchSortMetric = Query(default="date"),
    sort_dir: SortDirection = Query(default="desc"),
    limit: int = Query(default=25, ge=1, le=100),
    offset: int = Query(default=0, ge=0, le=50_000),
):
    effective_days = None if all_time else days
    _ensure_player_synced(account_id)
    try:
        total, matches = get_player_matches(
            account_id,
            mode=mode,
            result=result,
            side=side,
            party=party,
            hero_id=hero_id,
            days=effective_days,
            sort_by=sort_by,
            sort_dir=sort_dir,
            limit=limit,
            offset=offset,
        )
        return {
            "account_id": account_id,
            "mode": mode,
            "result": result,
            "side": side,
            "party": party,
            "hero_id": hero_id,
            "window_days": effective_days,
            "sort_by": sort_by,
            "sort_dir": sort_dir,
            "limit": limit,
            "offset": offset,
            "total": total,
            "matches": matches,
        }
    except Exception as exc:
        _raise_upstream_error(exc)


@app.get("/api/players/{account_id}/insights", response_model=InsightsResponse)
def player_insights(
    account_id: AccountIdPath,
    days: int = Query(default=90, ge=7, le=365),
    mode: QueueMode = Query(default="all"),
):
    _ensure_player_synced(account_id)
    try:
        insights = get_player_insights(account_id, days=days, mode=mode)
        return {
            "account_id": account_id,
            "mode": mode,
            "days": days,
            "insights": insights,
        }
    except Exception as exc:
        _raise_upstream_error(exc)


@app.get(
    "/api/players/{account_id}/insights/breakdown",
    response_model=InsightsBreakdownResponse,
)
def player_insights_breakdown(
    account_id: AccountIdPath,
    days: int | None = Query(default=90, ge=1, le=365),
    all_time: bool = Query(default=False),
    mode: QueueMode = Query(default="all"),
    tz: str = Query(default="UTC"),
):
    tz_candidate = tz.strip()
    if not tz_candidate:
        raise HTTPException(status_code=422, detail="Unknown IANA timezone.")
    try:
        tz_info = ZoneInfo(tz_candidate)
    except (ZoneInfoNotFoundError, ValueError) as exc:
        raise HTTPException(
            status_code=422,
            detail="Unknown IANA timezone.",
        ) from exc

    effective_days = None if all_time else days
    _ensure_player_synced(account_id)
    try:
        return get_player_insights_breakdown(
            account_id,
            days=effective_days,
            mode=mode,
            tz=tz_info.key or "UTC",
        )
    except Exception as exc:
        _raise_upstream_error(exc)
