from contextlib import contextmanager
import os
from pathlib import Path
import queue
import threading
import time
import psycopg
from dotenv import load_dotenv

load_dotenv()

SCHEMA_PATH = Path(__file__).resolve().parent.parent / "sql" / "schema.sql"
POOL_MAX_SIZE = 10
POOL_IDLE_TTL_SECONDS = 240.0
_schema_lock = threading.Lock()
_schema_initialized = False
_pool: queue.LifoQueue[psycopg.Connection] = queue.LifoQueue(maxsize=POOL_MAX_SIZE)
_conn_returned_at: dict[int, float] = {}

EMBEDDED_SCHEMA_SQL = """CREATE TABLE IF NOT EXISTS player_matches (
    account_id BIGINT NOT NULL,
    match_id BIGINT NOT NULL,
    hero_id INTEGER NOT NULL,
    player_slot INTEGER NOT NULL,
    radiant_win BOOLEAN NOT NULL,
    start_time BIGINT NOT NULL,
    duration INTEGER,
    lobby_type INTEGER,
    game_mode INTEGER,
    kills INTEGER,
    deaths INTEGER,
    assists INTEGER,
    party_size INTEGER,
    PRIMARY KEY (account_id, match_id)
);

ALTER TABLE player_matches ADD COLUMN IF NOT EXISTS lobby_type INTEGER;
ALTER TABLE player_matches ADD COLUMN IF NOT EXISTS game_mode INTEGER;
ALTER TABLE player_matches ADD COLUMN IF NOT EXISTS kills INTEGER;
ALTER TABLE player_matches ADD COLUMN IF NOT EXISTS deaths INTEGER;
ALTER TABLE player_matches ADD COLUMN IF NOT EXISTS assists INTEGER;
ALTER TABLE player_matches ADD COLUMN IF NOT EXISTS party_size INTEGER;

CREATE INDEX IF NOT EXISTS idx_player_matches_account_time
    ON player_matches (account_id, start_time DESC);

CREATE TABLE IF NOT EXISTS heroes (
    hero_id INTEGER PRIMARY KEY,
    localized_name TEXT NOT NULL,
    primary_attr TEXT,
    image_url TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS player_syncs (
    account_id BIGINT PRIMARY KEY,
    last_synced_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    matches_synced INTEGER NOT NULL DEFAULT 0,
    window_days INTEGER NOT NULL DEFAULT 90
);

CREATE TABLE IF NOT EXISTS player_profiles (
    account_id BIGINT PRIMARY KEY,
    persona_name TEXT,
    avatar_url TEXT,
    profile_url TEXT,
    rank_tier INTEGER,
    leaderboard_rank INTEGER,
    estimated_mmr INTEGER,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
"""


def _read_schema_sql() -> str:
    if SCHEMA_PATH.is_file():
        return SCHEMA_PATH.read_text(encoding="utf-8")
    return EMBEDDED_SCHEMA_SQL


def _get_connection_kwargs() -> dict:
    password = os.getenv("DB_PASSWORD")
    if not password:
        raise RuntimeError(
            "DB_PASSWORD environment variable is not set. "
            "Set DB_PASSWORD in your shell or a local .env file."
        )

    raw_port = os.getenv("DB_PORT", "5432")
    try:
        port = int(raw_port)
    except ValueError as exc:
        raise RuntimeError(f"DB_PORT must be a valid integer (got {raw_port!r}).") from exc
    if not (1 <= port <= 65535):
        raise RuntimeError(f"DB_PORT must be between 1 and 65535 (got {port}).")

    return {
        "host": os.getenv("DB_HOST", "localhost"),
        "port": port,
        "dbname": os.getenv("DB_NAME", "dota_analytics"),
        "user": os.getenv("DB_USER", "postgres"),
        "password": password,
    }


def _acquire_connection() -> psycopg.Connection:
    now = time.monotonic()
    while True:
        try:
            conn = _pool.get_nowait()
        except queue.Empty:
            break
        returned_at = _conn_returned_at.pop(id(conn), now)
        is_stale = (now - returned_at) > POOL_IDLE_TTL_SECONDS
        if conn.closed or conn.broken or is_stale:
            try:
                conn.close()
            except Exception:
                pass
            continue
        return conn

    database_url = (
        os.getenv("DATABASE_URL_POOLED", "").strip()
        or os.getenv("DATABASE_URL", "").strip()
        or os.getenv("POSTGRES_URL", "").strip()
    )
    if database_url:
        return psycopg.connect(database_url)

    kwargs = _get_connection_kwargs()
    return psycopg.connect(**kwargs)


def _release_connection(conn: psycopg.Connection) -> None:
    if conn.closed or conn.broken:
        _conn_returned_at.pop(id(conn), None)
        try:
            conn.close()
        except Exception:
            pass
        return

    try:
        _conn_returned_at[id(conn)] = time.monotonic()
        _pool.put_nowait(conn)
    except queue.Full:
        _conn_returned_at.pop(id(conn), None)
        conn.close()


@contextmanager
def get_connection():
    conn = _acquire_connection()
    try:
        yield conn
        if not conn.closed and not conn.broken and not conn.autocommit:
            conn.commit()
    except Exception:
        if not conn.closed and not conn.broken and not conn.autocommit:
            try:
                conn.rollback()
            except Exception:
                pass
        raise
    finally:
        _release_connection(conn)


def close_pool() -> None:
    while True:
        try:
            conn = _pool.get_nowait()
        except queue.Empty:
            break
        _conn_returned_at.pop(id(conn), None)
        try:
            conn.close()
        except Exception:
            pass
    _conn_returned_at.clear()


def ensure_schema():
    global _schema_initialized
    if _schema_initialized:
        return
    with _schema_lock:
        if _schema_initialized:
            return
        schema_sql = _read_schema_sql()
        with get_connection() as conn:
            with conn.cursor() as cur:
                cur.execute(schema_sql)
        _schema_initialized = True
