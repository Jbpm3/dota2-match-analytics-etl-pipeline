from contextlib import contextmanager
import os
from pathlib import Path
import queue
import threading
import psycopg
from dotenv import load_dotenv

load_dotenv()

SCHEMA_PATH = Path(__file__).resolve().parent.parent / "sql" / "schema.sql"
POOL_MAX_SIZE = 10
_schema_lock = threading.Lock()
_schema_initialized = False
_pool: queue.LifoQueue[psycopg.Connection] = queue.LifoQueue(maxsize=POOL_MAX_SIZE)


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
    while True:
        try:
            conn = _pool.get_nowait()
        except queue.Empty:
            break
        if conn.closed or conn.broken:
            try:
                conn.close()
            except Exception:
                pass
            continue
        return conn

    database_url = os.getenv("DATABASE_URL", "").strip()
    if database_url:
        return psycopg.connect(database_url)

    kwargs = _get_connection_kwargs()
    return psycopg.connect(**kwargs)


def _release_connection(conn: psycopg.Connection) -> None:
    if conn.closed or conn.broken:
        try:
            conn.close()
        except Exception:
            pass
        return

    try:
        _pool.put_nowait(conn)
    except queue.Full:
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
        try:
            conn.close()
        except Exception:
            pass


def ensure_schema():
    global _schema_initialized
    if _schema_initialized:
        return
    with _schema_lock:
        if _schema_initialized:
            return
        schema_sql = SCHEMA_PATH.read_text(encoding="utf-8")
        with get_connection() as conn:
            with conn.cursor() as cur:
                cur.execute(schema_sql)
        _schema_initialized = True
