"""Tests for Phase 5 deploy wiring: DATABASE_URL, /health/ready, CORS, and tzdata."""

import os
from pathlib import Path
import queue
import sys
import unittest
from unittest.mock import MagicMock, patch
from zoneinfo import ZoneInfo

from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parent.parent
SRC_DIR = ROOT / "src"
if str(SRC_DIR) not in sys.path:
    sys.path.insert(0, str(SRC_DIR))

import database  # noqa: E402
import server  # noqa: E402


def _mock_ready_conn(fetchone_row=(1,)):
    cursor = MagicMock()
    cursor.fetchone.return_value = fetchone_row
    conn = MagicMock()
    conn.__enter__.return_value = conn
    conn.__exit__.return_value = False
    conn.cursor.return_value.__enter__.return_value = cursor
    conn.cursor.return_value.__exit__.return_value = False
    return conn, cursor


class DatabaseUrlTests(unittest.TestCase):
    def test_database_url_takes_precedence_over_db_vars(self):
        fake_conn = MagicMock(closed=False, broken=False)
        empty_pool = queue.LifoQueue(maxsize=database.POOL_MAX_SIZE)
        uri = "postgresql://user:pass@neon.example.com/dota?sslmode=require"

        with (
            patch.object(database, "_pool", empty_pool),
            patch.dict(os.environ, {"DATABASE_URL": uri, "DB_PORT": "bad"}, clear=True),
            patch.object(database.psycopg, "connect", return_value=fake_conn) as mock_connect,
        ):
            conn = database._acquire_connection()

        self.assertIs(conn, fake_conn)
        mock_connect.assert_called_once_with(uri)

    def test_blank_database_url_falls_back_to_db_kwargs(self):
        fake_conn = MagicMock(closed=False, broken=False)
        empty_pool = queue.LifoQueue(maxsize=database.POOL_MAX_SIZE)
        env = {
            "DATABASE_URL": "   ",
            "DB_HOST": "db.local",
            "DB_PORT": "5433",
            "DB_NAME": "dota_test",
            "DB_USER": "tester",
            "DB_PASSWORD": "secret",
        }

        with (
            patch.object(database, "_pool", empty_pool),
            patch.dict(os.environ, env, clear=True),
            patch.object(database.psycopg, "connect", return_value=fake_conn) as mock_connect,
        ):
            conn = database._acquire_connection()

        self.assertIs(conn, fake_conn)
        mock_connect.assert_called_once_with(
            host="db.local",
            port=5433,
            dbname="dota_test",
            user="tester",
            password="secret",
        )


class ReadinessAndCorsTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(server.app)

    def test_health_liveness_stays_ok_without_db(self):
        with patch.object(server, "get_connection") as mock_get_conn:
            resp = self.client.get("/health")
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.json(), {"status": "ok"})
        mock_get_conn.assert_not_called()

    def test_health_ready_executes_select_1(self):
        conn, cursor = _mock_ready_conn()
        with patch.object(server, "get_connection", return_value=conn):
            resp = self.client.get("/health/ready")
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.json(), {"status": "ready"})
        cursor.execute.assert_called_once_with("SELECT 1")

    def test_health_ready_returns_generic_503_without_leaking_credentials(self):
        with patch.object(
            server,
            "get_connection",
            side_effect=RuntimeError("postgresql://admin:supersecret@host/db failed"),
        ):
            resp = self.client.get("/health/ready")
        self.assertEqual(resp.status_code, 503)
        detail = resp.json()["detail"]
        self.assertNotIn("supersecret", detail)
        self.assertNotIn("postgresql://", detail)

    def test_cors_allows_configured_origin_and_preflight(self):
        preflight = self.client.options(
            "/health",
            headers={
                "Origin": "http://localhost:5173",
                "Access-Control-Request-Method": "POST",
                "Access-Control-Request-Headers": "Content-Type",
            },
        )
        self.assertEqual(preflight.status_code, 200)
        self.assertEqual(
            preflight.headers.get("access-control-allow-origin"),
            "http://localhost:5173",
        )
        allow_methods = preflight.headers.get("access-control-allow-methods", "")
        for method in ("GET", "POST", "OPTIONS"):
            self.assertIn(method, allow_methods)

        disallowed = self.client.get(
            "/health", headers={"Origin": "https://unlisted.example"}
        )
        self.assertEqual(disallowed.status_code, 200)
        self.assertIsNone(disallowed.headers.get("access-control-allow-origin"))


class TimezoneDataTests(unittest.TestCase):
    def test_asia_manila_zoneinfo_available_and_tzdata_pinned(self):
        tz = ZoneInfo("Asia/Manila")
        self.assertEqual(tz.key, "Asia/Manila")
        reqs = (ROOT / "requirements.txt").read_text(encoding="utf-8")
        self.assertIn("tzdata==", reqs)


if __name__ == "__main__":
    unittest.main()
