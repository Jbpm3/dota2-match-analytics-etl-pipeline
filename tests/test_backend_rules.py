"""Baseline backend & SQL-rule tests (compatible with both unittest and pytest)."""

from datetime import date, datetime, timezone
from pathlib import Path
import sys
import unittest
from unittest.mock import MagicMock, patch

from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parent.parent
SRC_DIR = ROOT / "src"
if str(SRC_DIR) not in sys.path:
    sys.path.insert(0, str(SRC_DIR))

import queries  # noqa: E402
import server  # noqa: E402


def _mock_connection(fetchall_rows=None, fetchone_row=None):
    """Build a minimal context-managed psycopg connection mock."""
    cursor = MagicMock()
    cursor.fetchall.return_value = fetchall_rows if fetchall_rows is not None else []
    cursor.fetchone.return_value = fetchone_row

    conn = MagicMock()
    conn.__enter__.return_value = conn
    conn.__exit__.return_value = False
    conn.cursor.return_value.__enter__.return_value = cursor
    conn.cursor.return_value.__exit__.return_value = False
    return conn, cursor


class SqlRulesTests(unittest.TestCase):
    def test_win_condition_sql_checks_radiant_and_dire_slots(self):
        sql = queries.WIN_CONDITION_SQL
        self.assertIn("player_slot < 128 AND radiant_win = TRUE", sql)
        self.assertIn("player_slot >= 128 AND radiant_win = FALSE", sql)

    def test_mode_filter_sql_predicates_and_alias(self):
        self.assertEqual(queries._mode_filter_sql("all"), "")
        self.assertEqual(queries._mode_filter_sql("ranked"), "AND lobby_type = 7")
        self.assertEqual(queries._mode_filter_sql("turbo"), "AND game_mode = 23")
        self.assertEqual(
            queries._mode_filter_sql("unranked"),
            "AND lobby_type = 0 AND COALESCE(game_mode, 0) <> 23",
        )
        self.assertEqual(
            queries._mode_filter_sql("ranked", alias="pm"),
            "AND pm.lobby_type = 7",
        )
        self.assertEqual(
            queries._mode_filter_sql("unranked", alias="pm"),
            "AND pm.lobby_type = 0 AND COALESCE(pm.game_mode, 0) <> 23",
        )

    def test_mode_filter_sql_rejects_invalid_mode(self):
        with self.assertRaises(ValueError):
            queries._mode_filter_sql("ability_draft")

    def test_hero_sort_allowlist_contains_all_expected_keys(self):
        expected = {
            "win_rate",
            "matches",
            "net_wins",
            "kda",
            "kills",
            "low_deaths",
            "recent",
        }
        self.assertEqual(set(queries.HERO_SORT_ORDER_SQL.keys()), expected)

    def test_get_hero_performance_rejects_unknown_sort_key(self):
        with self.assertRaises(ValueError):
            queries.get_hero_performance(909467283, sort_by="hero_name; DROP TABLE heroes")

    def test_weekly_trends_granularity_and_utc_bucketing(self):
        conn, cursor = _mock_connection(
            fetchall_rows=[(date(2026, 12, 1), 4, 3, 1, 75.0)]
        )
        with patch.object(queries, "get_connection", return_value=conn):
            granularity, effective_days, points = queries.get_weekly_trends(
                909467283,
                start_date=date(2026, 12, 1),
                end_date=date(2026, 12, 10),
                mode="ranked",
            )
        sql, params = cursor.execute.call_args.args
        self.assertEqual(granularity, "day")
        self.assertEqual(effective_days, 10)
        self.assertEqual(len(points), 1)
        self.assertIn("AT TIME ZONE 'UTC'", sql)
        self.assertIn("AND lobby_type = 7", sql)
        self.assertEqual(params[0], 909467283)

        conn_week, cursor_week = _mock_connection(fetchall_rows=[])
        with patch.object(queries, "get_connection", return_value=conn_week):
            granularity_w, effective_days_w, _ = queries.get_weekly_trends(
                909467283,
                days=90,
                mode="all",
            )
        sql_w, _ = cursor_week.execute.call_args.args
        self.assertEqual(granularity_w, "week")
        self.assertEqual(effective_days_w, 90)
        self.assertIn("AT TIME ZONE 'UTC'", sql_w)

    def test_insights_sql_uses_utc_and_lag_window(self):
        conn, cursor = _mock_connection(fetchall_rows=[], fetchone_row=(0, 0))
        with patch.object(queries, "get_connection", return_value=conn):
            insights = queries.get_player_insights(909467283, days=90, mode="all")
        self.assertEqual(insights, [])
        executed_sql = [call.args[0] for call in cursor.execute.call_args_list]
        self.assertTrue(any("AT TIME ZONE 'UTC'" in sql for sql in executed_sql))
        self.assertTrue(any("LAG(is_win, 1)" in sql for sql in executed_sql))
        self.assertTrue(any("LAG(is_win, 2)" in sql for sql in executed_sql))


class ServerContractTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(server.app)

    def test_health_endpoint(self):
        resp = self.client.get("/health")
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.json(), {"status": "ok"})

    def test_account_lock_reuses_per_account_and_isolates_others(self):
        lock_a1 = server._get_account_lock(909467283)
        lock_a2 = server._get_account_lock(909467283)
        lock_b = server._get_account_lock(123456)
        self.assertIs(lock_a1, lock_a2)
        self.assertIsNot(lock_a1, lock_b)

    def test_account_id_bounds_validation(self):
        for bad_id in (0, -1, 76561198869733011):
            resp = self.client.get(f"/api/players/{bad_id}/summary")
            self.assertEqual(resp.status_code, 422, f"Expected 422 for {bad_id}")

    def test_search_rejects_short_or_whitespace_query(self):
        self.assertEqual(self.client.get("/api/players/search?q=a").status_code, 422)
        self.assertEqual(self.client.get("/api/players/search?q=%20%20").status_code, 422)

    def test_trends_rejects_partial_or_reversed_date_range(self):
        self.assertEqual(
            self.client.get("/api/players/909467283/trends?start_date=2026-12-01").status_code,
            422,
        )
        self.assertEqual(
            self.client.get(
                "/api/players/909467283/trends?start_date=2026-12-10&end_date=2026-12-01"
            ).status_code,
            422,
        )

    def test_trends_custom_range_returns_effective_days(self):
        with (
            patch.object(server, "_ensure_player_synced"),
            patch.object(
                server,
                "get_weekly_trends",
                return_value=(
                    "day",
                    10,
                    [
                        {
                            "week_start": "2026-12-01",
                            "matches_played": 2,
                            "wins": 1,
                            "losses": 1,
                            "win_rate": 50.0,
                        }
                    ],
                ),
            ),
        ):
            resp = self.client.get(
                "/api/players/909467283/trends?start_date=2026-12-01&end_date=2026-12-10"
            )
        self.assertEqual(resp.status_code, 200)
        body = resp.json()
        self.assertEqual(body["days"], 10)
        self.assertEqual(body["granularity"], "day")

    def test_heroes_endpoint_all_time_sets_window_days_null(self):
        with (
            patch.object(server, "_ensure_player_synced"),
            patch.object(server, "get_hero_performance", return_value=[]),
        ):
            resp = self.client.get("/api/players/909467283/heroes?all_time=true&sort_by=matches")
        self.assertEqual(resp.status_code, 200)
        body = resp.json()
        self.assertIsNone(body["window_days"])
        self.assertEqual(body["sort_by"], "matches")
        self.assertEqual(body["heroes"], [])

    def test_sync_endpoint_acquires_account_lock(self):
        fake_lock = MagicMock()
        fake_result = {
            "account_id": 909467283,
            "fetched_matches": 10,
            "inserted_matches": 2,
            "stored_matches": 100,
            "last_synced_at": datetime(2026, 12, 25, 12, 0, tzinfo=timezone.utc),
        }
        with (
            patch.object(server, "_get_account_lock", return_value=fake_lock),
            patch.object(server, "_sync_account", return_value=fake_result),
        ):
            resp = self.client.post("/api/players/909467283/sync?days=90")
        self.assertEqual(resp.status_code, 200)
        fake_lock.__enter__.assert_called_once()
        fake_lock.__exit__.assert_called_once()

    def test_db_error_returns_generic_503_without_leaking_details(self):
        with (
            patch.object(server, "_ensure_player_synced"),
            patch.object(
                server,
                "get_player_summary",
                side_effect=RuntimeError("secret password=supersecret"),
            ),
        ):
            resp = self.client.get("/api/players/909467283/summary")
        self.assertEqual(resp.status_code, 503)
        self.assertNotIn("supersecret", resp.json()["detail"])


if __name__ == "__main__":
    unittest.main()
