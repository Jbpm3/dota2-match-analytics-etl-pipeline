"""Tests for Phase 5 deploy wiring: DATABASE_URL, /health/ready, CORS, and tzdata."""

import json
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
import api  # noqa: E402
import requests  # noqa: E402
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
        with (
            patch.object(server, "ensure_schema") as mock_schema,
            patch.object(server, "get_connection", return_value=conn),
        ):
            resp = self.client.get("/health/ready")
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.json(), {"status": "ready"})
        mock_schema.assert_called_once()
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


class VercelServicesBundleTests(unittest.TestCase):
    def test_embedded_schema_matches_sql_file_and_falls_back(self):
        disk_sql = (ROOT / "sql" / "schema.sql").read_text(encoding="utf-8").strip()
        self.assertEqual(database.EMBEDDED_SCHEMA_SQL.strip(), disk_sql)
        with patch.object(database, "SCHEMA_PATH", ROOT / "missing_schema.sql"):
            self.assertEqual(database._read_schema_sql().strip(), disk_sql)

    def test_src_requirements_matches_root_runtime_pins(self):
        root_lines = {
            line.strip()
            for line in (ROOT / "requirements.txt").read_text(encoding="utf-8").splitlines()
            if line.strip() and not line.strip().startswith("#")
        }
        src_lines = {
            line.strip()
            for line in (ROOT / "src" / "requirements.txt").read_text(encoding="utf-8").splitlines()
            if line.strip() and not line.strip().startswith("#")
        }
        self.assertTrue(src_lines.issubset(root_lines))
        self.assertEqual(root_lines - src_lines, {"httpx==0.29.0", "pytest==9.2.0"})

    def test_vercel_services_config_has_isolated_roots_and_ordered_rewrites(self):
        cfg = json.loads((ROOT / "vercel.json").read_text(encoding="utf-8"))
        self.assertEqual(cfg["services"]["frontend"]["root"], "frontend")
        self.assertEqual(cfg["services"]["backend"]["root"], "src")
        self.assertEqual(cfg["services"]["backend"]["entrypoint"], "server:app")
        sources = [rule["source"] for rule in cfg["rewrites"]]
        self.assertEqual(sources[0], "/api/(.*)")
        self.assertEqual(sources[-1], "/(.*)")

    def test_stale_pooled_connection_is_recycled_after_idle_ttl(self):
        stale_conn = MagicMock(closed=False, broken=False)
        fresh_conn = MagicMock(closed=False, broken=False)
        test_pool = queue.LifoQueue(maxsize=database.POOL_MAX_SIZE)
        test_pool.put_nowait(stale_conn)
        uri = "postgresql://user:pass@neon.example.com/dota"

        with (
            patch.object(database, "_pool", test_pool),
            patch.dict(database._conn_returned_at, {id(stale_conn): 10.0}, clear=True),
            patch.object(database.time, "monotonic", return_value=10.0 + database.POOL_IDLE_TTL_SECONDS + 5.0),
            patch.dict(os.environ, {"POSTGRES_URL": uri}, clear=True),
            patch.object(database.psycopg, "connect", return_value=fresh_conn) as mock_connect,
        ):
            acquired = database._acquire_connection()

        stale_conn.close.assert_called_once()
        self.assertIs(acquired, fresh_conn)
        mock_connect.assert_called_once_with(uri)

    def test_search_timeout_uses_25s_window_and_actionable_504_detail(self):
        with patch.object(api, "_get_json", return_value=[]) as mock_get:
            api.search_players("joexd")
        self.assertEqual(mock_get.call_args.kwargs["timeout"], 25)

        client = TestClient(server.app)
        with patch.object(
            server,
            "search_players",
            side_effect=requests.Timeout("opendota slow"),
        ):
            resp = client.get("/api/players/search?q=joexd")
        self.assertEqual(resp.status_code, 504)
        self.assertIn("Friend ID", resp.json()["detail"])
        self.assertNotIn("syncing player matches", resp.json()["detail"])


if __name__ == "__main__":
    unittest.main()
