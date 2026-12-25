"""Tests for Phase 4B /matches endpoint and ec8d540 hardening (unittest & pytest compatible)."""

from datetime import datetime, timedelta, timezone
import os
from pathlib import Path
import queue
import sys
import unittest
from unittest.mock import MagicMock, patch

from fastapi.testclient import TestClient
import requests

ROOT = Path(__file__).resolve().parent.parent
SRC_DIR = ROOT / "src"
if str(SRC_DIR) not in sys.path:
    sys.path.insert(0, str(SRC_DIR))

import api  # noqa: E402
import database  # noqa: E402
import heroes  # noqa: E402
import queries  # noqa: E402
import server  # noqa: E402


def _mock_pool_connection(cursor_side_effects=None):
    """Build a context-managed psycopg connection mock with scripted cursor results."""
    cursor = MagicMock()
    if cursor_side_effects is not None:
        cursor.fetchone.side_effect = cursor_side_effects.get("fetchone", [])
        cursor.fetchall.side_effect = cursor_side_effects.get("fetchall", [])
    conn = MagicMock()
    conn.__enter__.return_value = conn
    conn.__exit__.return_value = False
    conn.cursor.return_value.__enter__.return_value = cursor
    conn.cursor.return_value.__exit__.return_value = False
    return conn, cursor


class MatchesQueryTests(unittest.TestCase):
    def test_classify_mode_label_precedence(self):
        # Turbo takes precedence over ranked/unranked lobby_type when game_mode == 23.
        self.assertEqual(queries._classify_mode_label(7, 23), "turbo")
        self.assertEqual(queries._classify_mode_label(0, 23), "turbo")
        self.assertEqual(queries._classify_mode_label(None, 23), "turbo")
        self.assertEqual(queries._classify_mode_label(7, 22), "ranked")
        self.assertEqual(queries._classify_mode_label(0, 1), "unranked")
        self.assertEqual(queries._classify_mode_label(0, None), "unranked")
        self.assertEqual(queries._classify_mode_label(9, 1), "other")
        self.assertEqual(queries._classify_mode_label(None, None), "other")

    def test_match_sort_allowlist_and_invalid_filter_rejections(self):
        self.assertEqual(
            set(queries.MATCH_SORT_EXPR_SQL.keys()),
            {"date", "duration", "kills", "deaths", "assists", "kda"},
        )
        with self.assertRaises(ValueError):
            queries.get_player_matches(909467283, sort_by="match_id; DROP TABLE heroes")
        with self.assertRaises(ValueError):
            queries.get_player_matches(909467283, sort_dir="sideways")
        with self.assertRaises(ValueError):
            queries.get_player_matches(909467283, result="draw")
        with self.assertRaises(ValueError):
            queries.get_player_matches(909467283, side="neutral")
        with self.assertRaises(ValueError):
            queries.get_player_matches(909467283, party="duo")
        with self.assertRaises(ValueError):
            queries.get_player_matches(909467283, mode="turbo_ranked")

    def test_get_player_matches_sql_predicates_and_param_binding(self):
        conn, cursor = _mock_pool_connection(
            {"fetchone": [(25,)], "fetchall": [[]]}
        )
        with patch.object(queries, "get_connection", return_value=conn):
            total, matches = queries.get_player_matches(
                909467283,
                mode="ranked",
                result="win",
                side="radiant",
                party="solo",
                hero_id=74,
                days=30,
                sort_by="kda",
                sort_dir="asc",
                limit=10,
                offset=20,
            )

        self.assertEqual((total, matches), (25, []))
        count_sql, count_params = cursor.execute.call_args_list[0].args
        rows_sql, rows_params = cursor.execute.call_args_list[1].args
        pm_win_sql = queries._win_condition_sql(alias="pm")

        self.assertIn("pm.account_id = %s", count_sql)
        self.assertIn("pm.start_time >= EXTRACT(EPOCH FROM NOW() - (%s * INTERVAL '1 day'))", count_sql)
        self.assertIn("pm.lobby_type = 7", count_sql)
        self.assertIn(pm_win_sql, count_sql)
        self.assertNotIn(f"NOT ({pm_win_sql})", count_sql)
        self.assertIn("pm.player_slot < 128", count_sql)
        self.assertIn("pm.party_size = 1", count_sql)
        self.assertIn("pm.hero_id = %s", count_sql)
        self.assertEqual(count_params, (909467283, 30, 74))

        self.assertIn("NULLS LAST", rows_sql)
        self.assertIn("ASC NULLS LAST", rows_sql)
        self.assertIn("pm.kills IS NOT NULL AND pm.deaths IS NOT NULL AND pm.assists IS NOT NULL", rows_sql)
        self.assertEqual(rows_params, (909467283, 30, 74, 10, 20))

    def test_get_player_matches_loss_dire_party_all_time_sql(self):
        conn, cursor = _mock_pool_connection(
            {"fetchone": [(1,)], "fetchall": [[]]}
        )
        with patch.object(queries, "get_connection", return_value=conn):
            queries.get_player_matches(
                909467283,
                mode="turbo",
                result="loss",
                side="dire",
                party="party",
                days=None,
                sort_by="date",
                sort_dir="desc",
            )

        count_sql, count_params = cursor.execute.call_args_list[0].args
        rows_sql, rows_params = cursor.execute.call_args_list[1].args
        pm_win_sql = queries._win_condition_sql(alias="pm")

        self.assertNotIn("INTERVAL '1 day'", count_sql)
        self.assertIn("pm.game_mode = 23", count_sql)
        self.assertIn(f"NOT ({pm_win_sql})", count_sql)
        self.assertIn("pm.player_slot >= 128", count_sql)
        self.assertIn("pm.party_size > 1", count_sql)
        self.assertEqual(count_params, (909467283,))
        self.assertIn("ORDER BY pm.start_time DESC, pm.match_id DESC", rows_sql)
        self.assertNotIn("NULLS LAST", rows_sql)
        self.assertEqual(rows_params, (909467283, 25, 0))

    def test_get_player_matches_row_mapping_kda_and_null_party(self):
        ts = 1_766_600_000
        rows = [
            # Zero-death match, solo, radiant win, turbo overriding lobby_type=7
            (101, 74, "Invoker", "https://img/inv.png", "int", 2, True, ts, 1500, 7, 23, 10, 0, 5, 1),
            # Partial-null KDA (deaths=None), null party_size, dire loss, ranked
            (102, 1, "Anti-Mage", None, "agi", 130, False, ts - 100, 2400, 7, 22, 10, None, 5, None),
            # Partial-null KDA (kills=None), party_size=3, dire win, unranked
            (103, 2, "Axe", None, "str", 128, True, ts - 200, None, 0, 1, None, 2, 4, 3),
        ]
        conn, _cursor = _mock_pool_connection(
            {"fetchone": [(3,)], "fetchall": [rows]}
        )
        with patch.object(queries, "get_connection", return_value=conn):
            total, matches = queries.get_player_matches(909467283)

        self.assertEqual(total, 3)
        self.assertEqual(len(matches), 3)

        m0 = matches[0]
        self.assertEqual(m0["side"], "radiant")
        self.assertEqual(m0["result"], "win")
        self.assertEqual(m0["mode_label"], "turbo")
        self.assertEqual(m0["kda"], 15.0)
        self.assertIs(m0["is_party"], False)
        self.assertEqual(m0["played_at"], datetime.fromtimestamp(ts, tz=timezone.utc))

        m1 = matches[1]
        self.assertEqual(m1["side"], "dire")
        self.assertEqual(m1["result"], "loss")
        self.assertEqual(m1["mode_label"], "ranked")
        self.assertIsNone(m1["kda"])
        self.assertIsNone(m1["is_party"])

        m2 = matches[2]
        self.assertEqual(m2["side"], "dire")
        self.assertEqual(m2["result"], "win")
        self.assertEqual(m2["mode_label"], "unranked")
        self.assertIsNone(m2["kda"])
        self.assertIs(m2["is_party"], True)
        self.assertIsNone(m2["duration_seconds"])


class MatchesEndpointContractTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(server.app)

    def test_matches_endpoint_default_shape(self):
        sample_match = {
            "match_id": 999000111,
            "hero_id": 74,
            "hero_name": "Invoker",
            "hero_image": "https://img/invoker.png",
            "primary_attr": "int",
            "player_slot": 1,
            "side": "radiant",
            "is_win": True,
            "result": "win",
            "start_time": 1_766_600_000,
            "played_at": datetime(2025, 12, 24, 18, 13, 20, tzinfo=timezone.utc),
            "duration_seconds": 2100,
            "lobby_type": 7,
            "game_mode": 22,
            "mode_label": "ranked",
            "party_size": 1,
            "is_party": False,
            "kills": 12,
            "deaths": 3,
            "assists": 15,
            "kda": 9.0,
        }
        with (
            patch.object(server, "_ensure_player_synced"),
            patch.object(
                server, "get_player_matches", return_value=(1, [sample_match])
            ) as mock_query,
        ):
            resp = self.client.get("/api/players/909467283/matches")

        self.assertEqual(resp.status_code, 200)
        body = resp.json()
        self.assertEqual(
            set(body.keys()),
            {
                "account_id",
                "mode",
                "result",
                "side",
                "party",
                "hero_id",
                "window_days",
                "sort_by",
                "sort_dir",
                "limit",
                "offset",
                "total",
                "matches",
            },
        )
        self.assertEqual(body["account_id"], 909467283)
        self.assertEqual(body["mode"], "all")
        self.assertEqual(body["window_days"], 90)
        self.assertEqual(body["limit"], 25)
        self.assertEqual(body["offset"], 0)
        self.assertEqual(body["total"], 1)
        self.assertEqual(body["matches"][0]["kda"], 9.0)
        self.assertEqual(body["matches"][0]["mode_label"], "ranked")
        mock_query.assert_called_once()

    def test_matches_endpoint_all_time_sets_window_days_none(self):
        with (
            patch.object(server, "_ensure_player_synced"),
            patch.object(
                server, "get_player_matches", return_value=(0, [])
            ) as mock_query,
        ):
            resp = self.client.get("/api/players/909467283/matches?all_time=true&hero_id=74")

        self.assertEqual(resp.status_code, 200)
        body = resp.json()
        self.assertIsNone(body["window_days"])
        self.assertEqual(body["hero_id"], 74)
        self.assertIsNone(mock_query.call_args.kwargs["days"])

    def test_matches_endpoint_rejects_invalid_params_with_422(self):
        invalid_urls = [
            "/api/players/0/matches",
            "/api/players/-5/matches",
            "/api/players/76561198869733011/matches",
            "/api/players/909467283/matches?sort_by=gold",
            "/api/players/909467283/matches?sort_dir=up",
            "/api/players/909467283/matches?result=draw",
            "/api/players/909467283/matches?side=mid",
            "/api/players/909467283/matches?party=stack",
            "/api/players/909467283/matches?limit=0",
            "/api/players/909467283/matches?limit=101",
            "/api/players/909467283/matches?offset=-1",
            "/api/players/909467283/matches?offset=50001",
            "/api/players/909467283/matches?hero_id=0",
            "/api/players/909467283/matches?hero_id=-3",
            "/api/players/909467283/matches?days=0",
            "/api/players/909467283/matches?days=366",
        ]
        for url in invalid_urls:
            with self.subTest(url=url):
                self.assertEqual(self.client.get(url).status_code, 422)


class HardeningRegressionTests(unittest.TestCase):
    def test_invalid_db_port_raises_and_returns_generic_503(self):
        client = TestClient(server.app)
        for bad_port in ("not-a-port", "0", "70000"):
            with self.subTest(bad_port=bad_port):
                with patch.dict(
                    os.environ,
                    {"DB_PASSWORD": "pw", "DB_PORT": bad_port},
                    clear=False,
                ):
                    with self.assertRaises(RuntimeError):
                        database._get_connection_kwargs()

                    # Force fresh connection acquisition path without hitting real pool.
                    empty_pool = queue.LifoQueue(maxsize=database.POOL_MAX_SIZE)
                    with (
                        patch.object(database, "_pool", empty_pool),
                        patch.object(database, "_schema_initialized", False),
                    ):
                        resp = client.get("/api/players/909467283/summary")

                self.assertEqual(resp.status_code, 503)
                detail = resp.json()["detail"]
                self.assertNotIn(bad_port, detail)
                self.assertNotIn("DB_PORT", detail)

    def test_summary_stored_agg_stays_unfiltered_on_mode_subsets(self):
        for mode in ("ranked", "turbo", "unranked"):
            with self.subTest(mode=mode):
                summary_row = (5, 3, 60.0, 2100, 2, 50.0, 42, 1_766_600_000, None, None, None, None, None, None, None)
                conn, cursor = _mock_pool_connection(
                    {"fetchone": [summary_row, None]}
                )
                with patch.object(queries, "get_connection", return_value=conn):
                    result = queries.get_player_summary(909467283, mode=mode)

                self.assertEqual(result["stored_matches"], 42)
                summary_sql = cursor.execute.call_args_list[0].args[0]
                stored_block = summary_sql.split("stored_agg AS (", 1)[1].split(")", 1)[0]
                self.assertNotIn("lobby_type", stored_block)
                self.assertNotIn("game_mode", stored_block)

    def test_api_get_json_retries_429_and_503_with_capped_retry_after(self):
        r429 = MagicMock(status_code=429, headers={"Retry-After": "99"})
        r503 = MagicMock(status_code=503, headers={})
        r200 = MagicMock(status_code=200, headers={})
        r200.json.return_value = {"ok": True}
        r200.raise_for_status.return_value = None

        session = MagicMock()
        session.get.side_effect = [r429, r503, r200]

        with patch.object(api.time, "sleep") as mock_sleep:
            data = api._get_json("https://example.test/data", session=session, retries=2)

        self.assertEqual(data, {"ok": True})
        self.assertEqual(session.get.call_count, 3)
        # First sleep capped at MAX_RETRY_AFTER_SECONDS (2.0), second uses 0.5 * 2**1 = 1.0.
        self.assertEqual(
            [c.args[0] for c in mock_sleep.call_args_list],
            [api.MAX_RETRY_AFTER_SECONDS, 1.0],
        )

    def test_api_get_json_raises_on_invalid_json(self):
        bad_resp = MagicMock(status_code=200, headers={})
        bad_resp.raise_for_status.return_value = None
        bad_resp.json.side_effect = ValueError("No JSON")
        session = MagicMock()
        session.get.return_value = bad_resp

        with self.assertRaises(requests.RequestException):
            api._get_json("https://example.test/bad", session=session, retries=0)

    def test_fetch_all_matches_deduplicates_and_honors_max_pages(self):
        page1 = [{"match_id": i} for i in range(1, 101)]
        # Duplicate match_id=100 appears on page 2, plus new ids up to 199.
        page2 = [{"match_id": 100}] + [{"match_id": i} for i in range(101, 200)]
        page3 = [{"match_id": i} for i in range(200, 300)]

        with patch.object(
            api, "fetch_match_history", side_effect=[page1, page2, page3]
        ) as mock_fetch:
            matches = api.fetch_all_matches(909467283, days=90, max_pages=2)

        self.assertEqual(mock_fetch.call_count, 2)
        ids = [m["match_id"] for m in matches]
        self.assertEqual(len(ids), 199)
        self.assertEqual(len(ids), len(set(ids)))

    def test_sync_heroes_if_stale_short_circuits_when_fresh(self):
        recent = datetime.now(timezone.utc) - timedelta(hours=1)
        with (
            patch.object(heroes, "_heroes_fetched_at", recent),
            patch.object(heroes, "get_connection") as mock_conn,
            patch.object(heroes, "fetch_hero_catalog") as mock_fetch,
        ):
            result = heroes.sync_heroes_if_stale()

        self.assertEqual(result, 0)
        mock_conn.assert_not_called()
        mock_fetch.assert_not_called()

    def test_get_connection_commits_rolls_back_and_discards_broken(self):
        good_conn = MagicMock(closed=False, broken=False, autocommit=False)
        test_pool = queue.LifoQueue(maxsize=database.POOL_MAX_SIZE)

        with (
            patch.object(database, "_pool", test_pool),
            patch.object(database, "_get_connection_kwargs", return_value={"dbname": "x"}),
            patch.object(database.psycopg, "connect", return_value=good_conn),
        ):
            with database.get_connection() as conn:
                self.assertIs(conn, good_conn)
            good_conn.commit.assert_called_once()
            self.assertEqual(test_pool.qsize(), 1)

            with self.assertRaises(RuntimeError):
                with database.get_connection():
                    raise RuntimeError("boom")
            good_conn.rollback.assert_called_once()
            self.assertEqual(test_pool.qsize(), 1)

            good_conn.broken = True
            with self.assertRaises(RuntimeError):
                with database.get_connection():
                    raise RuntimeError("broken")
            # Closed once when discarded on acquire and once on release.
            self.assertEqual(good_conn.close.call_count, 2)
            self.assertEqual(test_pool.qsize(), 0)


if __name__ == "__main__":
    unittest.main()
