import os
from pathlib import Path
import threading
import psycopg
from dotenv import load_dotenv

load_dotenv()

SCHEMA_PATH = Path(__file__).resolve().parent.parent / "sql" / "schema.sql"
_schema_lock = threading.Lock()
_schema_initialized = False


def get_connection():
    password = os.getenv("DB_PASSWORD")
    if not password:
        raise RuntimeError(
            "DB_PASSWORD environment variable is not set. "
            "Set DB_PASSWORD in your shell or a local .env file."
        )

    return psycopg.connect(
        host=os.getenv("DB_HOST", "localhost"),
        port=int(os.getenv("DB_PORT", "5432")),
        dbname=os.getenv("DB_NAME", "dota_analytics"),
        user=os.getenv("DB_USER", "postgres"),
        password=password,
    )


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
