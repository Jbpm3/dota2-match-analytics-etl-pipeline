"""Tests for Phase 4C /insights/breakdown and B-10..B-12, B-17..B-20 cleanups."""

from datetime import date, datetime, timedelta, timezone
import importlib
from pathlib import Path
import sys
import unittest
from unittest.mock import MagicMock, patch
from zoneinfo import ZoneInfo

from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parent.parent
SRC_DIR = ROOT / "src"
if str(SRC_DIR) not in sys.path:
    sys.path.insert(0, str(SRC_DIR))

import heroes  # noqa: E402
import queries  # noqa: E402
import server  # noqa: E402


def _scripted_conn(fetchone_seq=None, fetchall_seq=None):
    cursor = MagicMock()
    cursor.fetchone.side_effect = list(fetchone_seq or [])
    cursor.fetchall.side_effect = list(fetchall_seq or [])
    conn = MagicMock()
    conn.__enter__.return_value = conn
    conn.__exit__.return_value = False
    conn.cursor.return_value.__enter__.return_value = cursor
    conn.cursor.return_value.__exit__.return_value = False
    return conn, cursor


class InsightsBreakdownTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(server.app)

    def test_breakdown_query_shape_tz_binding_and_buckets(self):
        tz_name = "Asia/Manila"
        today_local = datetime.now(ZoneInfo(tz_name)).date()
        cal_day = today_local - timedelta(days=2)

        hero_rows = [
            # Climbers: >= 3g, >= 55% (exact boundary 11/20 = 55.0%)
            (74, "Invoker", "https://img/inv.png", "int", 20, 11),
            (1, "Anti-Mage", None, "agi", 10, 8),
            # Excluded from climber: 10/20 = 50%, 6/11 = 54.54%
            (2, "Axe", None, "str", 20, 10),
            (3, "Bane", None, "uni", 11, 6),
            # Traps: >= 5g, < 45% (45.0% exact boundary excluded)
            (10, "Morphling", None, "agi", 10, 4),
            (11, "Shadow Fiend", None, "agi", 20, 9),
            (12, "Pudge", None, "str", 12, 3),
        ]

        conn, cursor = _scripted_conn(
            fetchone_seq=[
                (40, 22),  # summary
                (20, 12, 15, 7, 5, 3),  # modes (ranked, unranked, turbo)
            ],
            fetchall_seq=[
                [(cal_day, 3, 2)],  # calendar
                [("morning", 5, 3), ("late_night", 10, 4)],  # tod
                [("fast", 8, 6, 1500), ("late", 12, 5, 3100)],  # pace
                [("radiant", 22, 14), ("dire", 18, 8)],  # side
                [("solo", 25, 14), ("party", 10, 6), ("unknown", 5, 2)],  # party
                [("after_2_wins", 7, 4), ("after_2_losses", 6, 2)],  # streaks
                hero_rows,  # heroes
            ],
        )

        with patch.object(queries, "get_connection", return_value=conn):
            result = queries.get_player_insights_breakdown(
                909467283,
                days=30,
                mode="ranked",
                tz=tz_name,
            )

        self.assertEqual(result["tz"], tz_name)
        self.assertEqual(result["window_days"], 30)
        self.assertEqual(
            result["summary"],
            {"total_matches": 40, "wins": 22, "losses": 18, "win_rate": 55.0},
        )
        self.assertEqual(len(result["activity_calendar"]), 30)
        self.assertEqual(result["activity_calendar"][-1]["date"], today_local.isoformat())
        self.assertIsNone(result["activity_calendar"][-1]["win_rate"])
        day_entry = next(
            d for d in result["activity_calendar"] if d["date"] == cal_day.isoformat()
        )
        self.assertEqual(day_entry["matches_played"], 3)
        self.assertEqual(day_entry["win_rate"], 66.7)

        self.assertEqual(
            [b["key"] for b in result["time_of_day"]],
            ["morning", "afternoon", "evening", "late_night"],
        )
        self.assertIsNone(result["time_of_day"][1]["win_rate"])
        self.assertEqual(result["time_of_day"][3]["hours_label"], "23:00-04:59")

        self.assertEqual(
            [b["key"] for b in result["game_pace"]],
            ["fast", "mid", "late"],
        )
        self.assertEqual(result["game_pace"][0]["avg_duration_seconds"], 1500)
        self.assertIsNone(result["game_pace"][1]["avg_duration_seconds"])

        self.assertEqual(result["lobby_splits"]["party"]["unknown_matches"], 5)
        self.assertEqual(
            [m["key"] for m in result["lobby_splits"]["modes"]],
            ["ranked", "unranked", "turbo"],
        )
        self.assertEqual(
            [s["key"] for s in result["streak_outcomes"]],
            ["after_2_wins", "after_1_win", "after_1_loss", "after_2_losses"],
        )

        # Climbers: Anti-Mage (+6 net), Invoker (+2 net, 55.0% exact boundary)
        self.assertEqual(
            [h["hero_id"] for h in result["hero_pool"]["climbers"]],
            [1, 74],
        )
        # Traps: Pudge (12g, 25%), Morphling (10g, 40%). Shadow Fiend (9/20 = 45.0%) excluded.
        self.assertEqual(
            [h["hero_id"] for h in result["hero_pool"]["traps"]],
            [12, 10],
        )

        # Verify tz is bound via %s (never interpolated raw) and LAG runs before outer window filter.
        executed = [(c.args[0], c.args[1]) for c in cursor.execute.call_args_list]
        cal_sql, cal_params = executed[1]
        tod_sql, tod_params = executed[2]
        modes_sql, _modes_params = executed[6]
        streak_sql, _streak_params = executed[7]
        hero_sql, _hero_params = executed[8]

        self.assertNotIn(tz_name, cal_sql)
        self.assertEqual(cal_params[0], tz_name)
        self.assertNotIn(tz_name, tod_sql)
        self.assertEqual(tod_params[0], tz_name)
        self.assertNotIn("AND lobby_type = 7", modes_sql)
        ordered_block = streak_sql.split("ordered_matches AS (", 1)[1].split(")", 1)[0]
        self.assertNotIn("INTERVAL '1 day'", ordered_block)
        self.assertIn("INTERVAL '1 day'", streak_sql.split("FROM with_prev", 1)[1])
        self.assertIn(queries._win_condition_sql(alias="pm"), hero_sql)

    def test_breakdown_endpoint_validates_tz_and_all_time(self):
        for bad_tz in ("Mars/Olympus", "%20%20", "UTC;DROP"):
            with self.subTest(bad_tz=bad_tz):
                resp = self.client.get(
                    f"/api/players/909467283/insights/breakdown?tz={bad_tz}"
                )
                self.assertEqual(resp.status_code, 422)

        for bad_days in (0, 366):
            with self.subTest(bad_days=bad_days):
                resp = self.client.get(
                    f"/api/players/909467283/insights/breakdown?days={bad_days}"
                )
                self.assertEqual(resp.status_code, 422)

        fake_payload = {
            "account_id": 909467283,
            "mode": "all",
            "window_days": None,
            "tz": "Asia/Manila",
            "summary": {"total_matches": 0, "wins": 0, "losses": 0, "win_rate": 0.0},
            "activity_calendar": [],
            "time_of_day": [],
            "game_pace": [],
            "lobby_splits": {
                "side": [],
                "party": {
                    "solo": {"key": "solo", "label": "Solo", "matches_played": 0, "wins": 0, "losses": 0, "win_rate": None},
                    "party": {"key": "party", "label": "Party", "matches_played": 0, "wins": 0, "losses": 0, "win_rate": None},
                    "unknown_matches": 0,
                },
                "modes": [],
            },
            "streak_outcomes": [],
            "hero_pool": {"climbers": [], "traps": []},
        }
        with (
            patch.object(server, "_ensure_player_synced"),
            patch.object(
                server, "get_player_insights_breakdown", return_value=fake_payload
            ) as mock_fn,
        ):
            resp = self.client.get(
                "/api/players/909467283/insights/breakdown?all_time=true&tz=Asia/Manila"
            )
            short_resp = self.client.get(
                "/api/players/909467283/insights/breakdown?days=3&tz=UTC"
            )
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(short_resp.status_code, 200)
        self.assertIsNone(resp.json()["window_days"])
        self.assertIsNone(mock_fn.call_args_list[0].kwargs["days"])
        self.assertEqual(mock_fn.call_args_list[0].kwargs["tz"], "Asia/Manila")
        self.assertEqual(mock_fn.call_args_list[1].kwargs["days"], 3)
        self.assertEqual(mock_fn.call_args_list[1].kwargs["tz"], "UTC")


class CleanupRegressionTests(unittest.TestCase):
    def test_b10_extract_import_does_not_call_network(self):
        sys.modules.pop("extract", None)
        with patch("requests.get") as mock_get:
            mod = importlib.import_module("extract")
        mock_get.assert_not_called()
        self.assertTrue(callable(mod.get_player_stats))
        self.assertTrue(callable(mod.print_team))

    def test_b11_b12_insights_outer_lag_and_symmetric_time_of_day(self):
        # Day & Evening worse (40%) than Late Night (60%)
        conn, cursor = _scripted_conn(
            fetchone_seq=[(0, 0)],
            fetchall_seq=[
                [("day_evening", 10, 4), ("late_night", 10, 6)],
                [],
                [],
                [],
            ],
        )
        with patch.object(queries, "get_connection", return_value=conn):
            insights = queries.get_player_insights(909467283, days=90, mode="all")

        tod = next(item for item in insights if item["key"] == "time_of_day")
        self.assertEqual(tod["win_rate"], 40.0)
        self.assertEqual(tod["tone"], "loss")

        hero_sql = cursor.execute.call_args_list[2].args[0]
        streak_sql = cursor.execute.call_args_list[4].args[0]
        self.assertIn(queries._win_condition_sql(alias="pm"), hero_sql)
        ordered_block = streak_sql.split("ordered_matches AS (", 1)[1].split(")", 1)[0]
        self.assertNotIn("INTERVAL '1 day'", ordered_block)
        self.assertIn("INTERVAL '1 day'", streak_sql.split("FROM with_prev", 1)[1])

    def test_b18_get_player_matches_short_circuits_empty_or_out_of_range(self):
        for total, offset in ((0, 0), (10, 10), (10, 25)):
            with self.subTest(total=total, offset=offset):
                conn, cursor = _scripted_conn(fetchone_seq=[(total,)])
                with patch.object(queries, "get_connection", return_value=conn):
                    got_total, got_rows = queries.get_player_matches(
                        909467283, offset=offset
                    )
                self.assertEqual((got_total, got_rows), (total, []))
                self.assertEqual(cursor.execute.call_count, 1)

    def test_b19_hero_performance_requires_full_kda_and_uses_pm_alias(self):
        conn, cursor = _scripted_conn(fetchall_seq=[[]])
        with patch.object(queries, "get_connection", return_value=conn):
            queries.get_hero_performance(909467283, days=30, mode="ranked")
        sql = cursor.execute.call_args.args[0]
        self.assertIn(queries._win_condition_sql(alias="pm"), sql)
        self.assertIn(
            "pm.kills IS NOT NULL AND pm.deaths IS NOT NULL AND pm.assists IS NOT NULL",
            sql,
        )
        self.assertIn("FILTER (WHERE has_full_kda)", sql)

    def test_b20_heroes_respects_smaller_max_age_hours(self):
        two_hours_ago = datetime.now(timezone.utc) - timedelta(hours=2)
        conn, _cursor = _scripted_conn(fetchone_seq=[(120, two_hours_ago)])
        with (
            patch.object(heroes, "_heroes_fetched_at", two_hours_ago),
            patch.object(heroes, "get_connection", return_value=conn),
            patch.object(heroes, "fetch_hero_catalog", return_value=[]) as mock_fetch,
        ):
            # Fresh for 24h window -> short-circuit without DB call
            self.assertEqual(heroes.sync_heroes_if_stale(max_age_hours=24), 0)
            conn.cursor.assert_not_called()
            # Stale for 1h window -> hits DB and checks catalog
            heroes.sync_heroes_if_stale(max_age_hours=1)
            mock_fetch.assert_called_once()


if __name__ == "__main__":
    unittest.main()
