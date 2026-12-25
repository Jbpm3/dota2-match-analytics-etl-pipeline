from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo

from database import get_connection


def _win_condition_sql(alias: str = "") -> str:
    prefix = f"{alias}." if alias else ""
    return (
        f"(({prefix}player_slot < 128 AND {prefix}radiant_win = TRUE) "
        f"OR ({prefix}player_slot >= 128 AND {prefix}radiant_win = FALSE))"
    )


def _calc_win_rate(wins: int, matches_played: int) -> float | None:
    if matches_played <= 0:
        return None
    return round((wins / matches_played) * 100, 1)


WIN_CONDITION_SQL = _win_condition_sql()

MIN_INSIGHT_SAMPLE = 3
VALID_MODES = {"all", "ranked", "unranked", "turbo"}
VALID_MATCH_RESULTS = {"all", "win", "loss"}
VALID_MATCH_SIDES = {"all", "radiant", "dire"}
VALID_MATCH_PARTIES = {"all", "solo", "party"}
SORT_DIR_SQL = {"asc": "ASC", "desc": "DESC"}

HERO_SORT_ORDER_SQL = {
    "win_rate": "qualified DESC, win_rate DESC, hs.wins DESC, hs.matches_played DESC, hs.hero_id ASC",
    "matches": "hs.matches_played DESC, win_rate DESC, hs.wins DESC, hs.hero_id ASC",
    "net_wins": "(hs.wins - (hs.matches_played - hs.wins)) DESC, win_rate DESC, hs.matches_played DESC, hs.hero_id ASC",
    "kda": "hs.has_kda DESC, hs.avg_kda DESC NULLS LAST, hs.matches_played DESC, hs.hero_id ASC",
    "kills": "hs.has_kda DESC, hs.avg_kills DESC NULLS LAST, hs.matches_played DESC, hs.hero_id ASC",
    "low_deaths": "hs.has_kda DESC, hs.avg_deaths ASC NULLS LAST, hs.matches_played DESC, hs.hero_id ASC",
    "recent": "hs.last_played_epoch DESC, hs.matches_played DESC, hs.hero_id ASC",
}

MATCH_SORT_EXPR_SQL = {
    "date": "pm.start_time",
    "duration": "pm.duration",
    "kills": "pm.kills",
    "deaths": "pm.deaths",
    "assists": "pm.assists",
    "kda": (
        "CASE WHEN pm.kills IS NOT NULL AND pm.deaths IS NOT NULL AND pm.assists IS NOT NULL "
        "THEN (pm.kills + pm.assists)::NUMERIC / GREATEST(pm.deaths, 1) "
        "ELSE NULL END"
    ),
}


def _classify_mode_label(lobby_type: int | None, game_mode: int | None) -> str:
    if game_mode == 23:
        return "turbo"
    if lobby_type == 7:
        return "ranked"
    if lobby_type == 0:
        return "unranked"
    return "other"


def _mode_filter_sql(mode: str, alias: str = "") -> str:
    if mode not in VALID_MODES:
        raise ValueError(f"Unsupported mode filter: {mode}")

    prefix = f"{alias}." if alias else ""
    if mode == "ranked":
        return f"AND {prefix}lobby_type = 7"
    if mode == "turbo":
        return f"AND {prefix}game_mode = 23"
    if mode == "unranked":
        return f"AND {prefix}lobby_type = 0 AND COALESCE({prefix}game_mode, 0) <> 23"
    return ""


def get_sync_status(account_id: int):
    query = """
        SELECT account_id, last_synced_at, matches_synced, window_days
        FROM player_syncs
        WHERE account_id = %s
    """

    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(query, (account_id,))
            row = cur.fetchone()

    if row is None:
        return None

    return {
        "account_id": row[0],
        "last_synced_at": row[1],
        "matches_synced": row[2],
        "window_days": row[3],
    }


def is_player_profile_stale(account_id: int, max_age_hours: int = 24) -> bool:
    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT updated_at >= NOW() - (%s * INTERVAL '1 hour')
                FROM player_profiles
                WHERE account_id = %s
                """,
                (max_age_hours, account_id),
            )
            row = cur.fetchone()
            return row is None or not bool(row[0])


def get_player_summary(account_id: int, mode: str = "all"):
    mode_sql = _mode_filter_sql(mode)
    pm_mode_sql = _mode_filter_sql(mode, alias="pm")
    pm_win_sql = _win_condition_sql(alias="pm")

    summary_query = f"""
        WITH recent_20 AS (
            SELECT player_slot, radiant_win, duration
            FROM player_matches
            WHERE account_id = %s
              {mode_sql}
            ORDER BY start_time DESC, match_id DESC
            LIMIT 20
        ),
        recent_agg AS (
            SELECT
                COUNT(*) AS total_matches,
                COALESCE(SUM(CASE WHEN {WIN_CONDITION_SQL} THEN 1 ELSE 0 END), 0) AS recent_wins,
                COALESCE(
                    ROUND(
                        (
                            SUM(CASE WHEN {WIN_CONDITION_SQL} THEN 1 ELSE 0 END)::NUMERIC
                            / NULLIF(COUNT(*), 0)
                        ) * 100,
                        2
                    ),
                    0
                ) AS win_rate,
                ROUND(AVG(duration))::INTEGER AS avg_duration_seconds
            FROM recent_20
        ),
        weekly_agg AS (
            SELECT
                COUNT(*) AS weekly_matches,
                COALESCE(
                    ROUND(
                        (
                            SUM(CASE WHEN {WIN_CONDITION_SQL} THEN 1 ELSE 0 END)::NUMERIC
                            / NULLIF(COUNT(*), 0)
                        ) * 100,
                        2
                    ),
                    0
                ) AS weekly_win_rate
            FROM player_matches
            WHERE account_id = %s
              {mode_sql}
              AND start_time >= EXTRACT(EPOCH FROM NOW() - INTERVAL '7 days')
        ),
        stored_agg AS (
            SELECT
                COUNT(*) AS stored_matches,
                MAX(start_time + COALESCE(duration, 0)) AS last_match_epoch
            FROM player_matches
            WHERE account_id = %s
        )
        SELECT
            recent_agg.total_matches,
            recent_agg.recent_wins,
            recent_agg.win_rate,
            recent_agg.avg_duration_seconds,
            weekly_agg.weekly_matches,
            weekly_agg.weekly_win_rate,
            stored_agg.stored_matches,
            stored_agg.last_match_epoch,
            ps.last_synced_at,
            pp.persona_name,
            pp.avatar_url,
            pp.profile_url,
            pp.rank_tier,
            pp.leaderboard_rank,
            pp.estimated_mmr
        FROM recent_agg
        CROSS JOIN weekly_agg
        CROSS JOIN stored_agg
        LEFT JOIN player_syncs ps ON ps.account_id = %s
        LEFT JOIN player_profiles pp ON pp.account_id = %s
    """

    best_hero_query = f"""
        WITH weekly_heroes AS (
            SELECT
                pm.hero_id,
                COUNT(*) AS matches_played,
                SUM(CASE WHEN {pm_win_sql} THEN 1 ELSE 0 END) AS wins
            FROM player_matches pm
            WHERE pm.account_id = %s
              {pm_mode_sql}
              AND pm.start_time >= EXTRACT(EPOCH FROM NOW() - INTERVAL '7 days')
            GROUP BY pm.hero_id
            HAVING COUNT(*) >= 3
        )
        SELECT
            wh.hero_id,
            COALESCE(h.localized_name, 'Hero #' || wh.hero_id::TEXT) AS hero_name,
            h.image_url,
            wh.matches_played,
            wh.wins,
            ROUND((wh.wins::NUMERIC / NULLIF(wh.matches_played, 0)) * 100, 2) AS win_rate
        FROM weekly_heroes wh
        LEFT JOIN heroes h ON h.hero_id = wh.hero_id
        ORDER BY win_rate DESC, wh.wins DESC, wh.matches_played DESC, wh.hero_id ASC
        LIMIT 1
    """

    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                summary_query,
                (account_id, account_id, account_id, account_id, account_id),
            )
            row = cur.fetchone()

            cur.execute(best_hero_query, (account_id,))
            hero_row = cur.fetchone()

    best_hero = None
    if hero_row is not None:
        best_hero = {
            "hero_id": hero_row[0],
            "hero_name": hero_row[1],
            "hero_image": hero_row[2],
            "matches_played": hero_row[3],
            "wins": hero_row[4],
            "win_rate": float(hero_row[5]),
        }

    last_match_played_at = None
    if row[7] is not None:
        last_match_played_at = datetime.fromtimestamp(int(row[7]), tz=timezone.utc)

    profile = None
    if any(value is not None for value in row[9:15]):
        profile = {
            "persona_name": row[9],
            "avatar_url": row[10],
            "profile_url": row[11],
            "rank_tier": row[12],
            "leaderboard_rank": row[13],
            "estimated_mmr": row[14],
        }

    return {
        "account_id": account_id,
        "mode": mode,
        "total_matches": row[0],
        "recent_wins": row[1],
        "win_rate": float(row[2]),
        "avg_duration_seconds": row[3],
        "weekly_matches": row[4],
        "weekly_win_rate": float(row[5]),
        "stored_matches": row[6],
        "last_match_played_at": last_match_played_at,
        "last_synced_at": row[8],
        "profile": profile,
        "best_hero": best_hero,
    }


def get_weekly_trends(
    account_id: int,
    days: int = 90,
    start_date: date | None = None,
    end_date: date | None = None,
    mode: str = "all",
):
    mode_sql = _mode_filter_sql(mode)

    if start_date is not None and end_date is not None:
        start_ts = int(datetime.combine(start_date, time.min, tzinfo=timezone.utc).timestamp())
        end_exclusive = datetime.combine(
            end_date + timedelta(days=1),
            time.min,
            tzinfo=timezone.utc,
        )
        end_ts = int(end_exclusive.timestamp())
        span_days = (end_date - start_date).days + 1
        effective_days = span_days
        granularity = "day" if span_days <= 14 else "week"
        date_filter = "AND start_time >= %s AND start_time < %s"
        params: tuple = (account_id, start_ts, end_ts)
    else:
        effective_days = days
        granularity = "day" if days <= 14 else "week"
        date_filter = "AND start_time >= EXTRACT(EPOCH FROM NOW() - (%s * INTERVAL '1 day'))"
        params = (account_id, days)

    query = f"""
        WITH bucketed_stats AS (
            SELECT
                DATE_TRUNC('{granularity}', TO_TIMESTAMP(start_time) AT TIME ZONE 'UTC')::DATE AS bucket_start,
                COUNT(*) AS matches_played,
                SUM(CASE WHEN {WIN_CONDITION_SQL} THEN 1 ELSE 0 END) AS wins
            FROM player_matches
            WHERE account_id = %s
              {mode_sql}
              {date_filter}
            GROUP BY bucket_start
        )
        SELECT
            bucket_start,
            matches_played,
            wins,
            matches_played - wins AS losses,
            ROUND((wins::NUMERIC / NULLIF(matches_played, 0)) * 100, 2) AS win_rate
        FROM bucketed_stats
        ORDER BY bucket_start ASC
    """

    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(query, params)
            rows = cur.fetchall()

    points = [
        {
            "week_start": row[0].isoformat(),
            "matches_played": row[1],
            "wins": row[2],
            "losses": row[3],
            "win_rate": float(row[4]),
        }
        for row in rows
    ]
    return granularity, effective_days, points


def get_hero_performance(
    account_id: int,
    days: int | None = 7,
    min_matches: int = 3,
    limit: int | None = None,
    mode: str = "all",
    sort_by: str = "win_rate",
):
    pm_mode_sql = _mode_filter_sql(mode, alias="pm")
    pm_win_sql = _win_condition_sql(alias="pm")
    order_by_sql = HERO_SORT_ORDER_SQL.get(sort_by)
    if order_by_sql is None:
        raise ValueError(f"Unsupported hero sort metric: {sort_by}")

    time_filter = ""
    params: list = [account_id]
    if days is not None:
        time_filter = "AND pm.start_time >= EXTRACT(EPOCH FROM NOW() - (%s * INTERVAL '1 day'))"
        params.append(days)

    limit_clause = ""
    params.append(min_matches)
    if limit is not None:
        limit_clause = "LIMIT %s"
        params.append(limit)

    query = f"""
        WITH hero_matches AS (
            SELECT
                pm.hero_id,
                pm.start_time,
                {pm_win_sql} AS is_win,
                (pm.kills IS NOT NULL AND pm.deaths IS NOT NULL AND pm.assists IS NOT NULL) AS has_full_kda,
                pm.kills,
                pm.deaths,
                pm.assists
            FROM player_matches pm
            WHERE pm.account_id = %s
              {pm_mode_sql}
              {time_filter}
        ),
        hero_stats AS (
            SELECT
                hero_id,
                COUNT(*) AS matches_played,
                SUM(CASE WHEN is_win THEN 1 ELSE 0 END) AS wins,
                ROUND(AVG(kills) FILTER (WHERE has_full_kda)::NUMERIC, 1) AS avg_kills,
                ROUND(AVG(deaths) FILTER (WHERE has_full_kda)::NUMERIC, 1) AS avg_deaths,
                ROUND(AVG(assists) FILTER (WHERE has_full_kda)::NUMERIC, 1) AS avg_assists,
                ROUND(
                    (
                        (
                            COALESCE(AVG(kills) FILTER (WHERE has_full_kda), 0)
                            + COALESCE(AVG(assists) FILTER (WHERE has_full_kda), 0)
                        )
                        / GREATEST(COALESCE(AVG(deaths) FILTER (WHERE has_full_kda), 1), 1)
                    )::NUMERIC,
                    2
                ) AS avg_kda,
                BOOL_OR(has_full_kda) AS has_kda,
                MAX(start_time) AS last_played_epoch
            FROM hero_matches
            GROUP BY hero_id
        )
        SELECT
            hs.hero_id,
            COALESCE(h.localized_name, 'Hero #' || hs.hero_id::TEXT) AS hero_name,
            h.image_url,
            h.primary_attr,
            hs.matches_played,
            hs.wins,
            hs.matches_played - hs.wins AS losses,
            ROUND((hs.wins::NUMERIC / NULLIF(hs.matches_played, 0)) * 100, 2) AS win_rate,
            (hs.matches_played >= %s) AS qualified,
            hs.has_kda,
            hs.avg_kills,
            hs.avg_deaths,
            hs.avg_assists,
            hs.avg_kda,
            hs.last_played_epoch
        FROM hero_stats hs
        LEFT JOIN heroes h ON h.hero_id = hs.hero_id
        ORDER BY {order_by_sql}
        {limit_clause}
    """

    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(query, tuple(params))
            rows = cur.fetchall()

    results = []
    for row in rows:
        has_kda = bool(row[9])
        last_played_at = (
            datetime.fromtimestamp(int(row[14]), tz=timezone.utc)
            if row[14] is not None
            else None
        )
        results.append(
            {
                "hero_id": row[0],
                "hero_name": row[1],
                "hero_image": row[2],
                "primary_attr": row[3],
                "matches_played": row[4],
                "wins": row[5],
                "losses": row[6],
                "net_wins": row[5] - row[6],
                "win_rate": float(row[7]),
                "qualified": bool(row[8]),
                "avg_kills": float(row[10]) if has_kda and row[10] is not None else None,
                "avg_deaths": float(row[11]) if has_kda and row[11] is not None else None,
                "avg_assists": float(row[12]) if has_kda and row[12] is not None else None,
                "avg_kda": float(row[13]) if has_kda and row[13] is not None else None,
                "last_played_at": last_played_at,
            }
        )

    return results


def get_player_insights(account_id: int, days: int = 90, mode: str = "all"):
    mode_sql = _mode_filter_sql(mode)
    pm_mode_sql = _mode_filter_sql(mode, alias="pm")
    pm_win_sql = _win_condition_sql(alias="pm")

    time_of_day_query = f"""
        SELECT
            CASE
                WHEN EXTRACT(HOUR FROM TO_TIMESTAMP(start_time) AT TIME ZONE 'UTC') >= 23
                  OR EXTRACT(HOUR FROM TO_TIMESTAMP(start_time) AT TIME ZONE 'UTC') < 5
                THEN 'late_night'
                ELSE 'day_evening'
            END AS period,
            COUNT(*) AS matches_played,
            SUM(CASE WHEN {WIN_CONDITION_SQL} THEN 1 ELSE 0 END) AS wins
        FROM player_matches
        WHERE account_id = %s
          {mode_sql}
          AND start_time >= EXTRACT(EPOCH FROM NOW() - (%s * INTERVAL '1 day'))
        GROUP BY period
    """

    pace_query = f"""
        SELECT
            CASE
                WHEN duration < 1800 THEN 'fast'
                WHEN duration < 2700 THEN 'mid'
                ELSE 'late'
            END AS pace_bucket,
            COUNT(*) AS matches_played,
            SUM(CASE WHEN {WIN_CONDITION_SQL} THEN 1 ELSE 0 END) AS wins
        FROM player_matches
        WHERE account_id = %s
          {mode_sql}
          AND start_time >= EXTRACT(EPOCH FROM NOW() - (%s * INTERVAL '1 day'))
          AND duration IS NOT NULL
        GROUP BY pace_bucket
    """

    hero_pool_query = f"""
        WITH hero_agg AS (
            SELECT
                pm.hero_id,
                COALESCE(h.localized_name, 'Hero #' || pm.hero_id::TEXT) AS hero_name,
                COUNT(*) AS matches_played,
                SUM(CASE WHEN {pm_win_sql} THEN 1 ELSE 0 END) AS wins
            FROM player_matches pm
            LEFT JOIN heroes h ON h.hero_id = pm.hero_id
            WHERE pm.account_id = %s
              {pm_mode_sql}
              AND pm.start_time >= EXTRACT(EPOCH FROM NOW() - (%s * INTERVAL '1 day'))
            GROUP BY pm.hero_id, h.localized_name
        )
        SELECT
            hero_name,
            matches_played,
            wins,
            ROUND((wins::NUMERIC / NULLIF(matches_played, 0)) * 100, 1) AS win_rate
        FROM hero_agg
        ORDER BY matches_played DESC, win_rate ASC
    """

    side_query = f"""
        SELECT
            CASE WHEN player_slot < 128 THEN 'radiant' ELSE 'dire' END AS side,
            COUNT(*) AS matches_played,
            SUM(CASE WHEN {WIN_CONDITION_SQL} THEN 1 ELSE 0 END) AS wins
        FROM player_matches
        WHERE account_id = %s
          {mode_sql}
          AND start_time >= EXTRACT(EPOCH FROM NOW() - (%s * INTERVAL '1 day'))
        GROUP BY side
    """

    streak_query = f"""
        WITH ordered_matches AS (
            SELECT
                start_time,
                match_id,
                {WIN_CONDITION_SQL} AS is_win
            FROM player_matches
            WHERE account_id = %s
              {mode_sql}
        ),
        with_prev AS (
            SELECT
                start_time,
                is_win,
                LAG(is_win, 1) OVER (ORDER BY start_time ASC, match_id ASC) AS prev_1,
                LAG(is_win, 2) OVER (ORDER BY start_time ASC, match_id ASC) AS prev_2
            FROM ordered_matches
        )
        SELECT
            COUNT(*) AS matches_played,
            COALESCE(SUM(CASE WHEN is_win THEN 1 ELSE 0 END), 0) AS wins
        FROM with_prev
        WHERE prev_1 = FALSE AND prev_2 = FALSE
          AND start_time >= EXTRACT(EPOCH FROM NOW() - (%s * INTERVAL '1 day'))
    """

    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(time_of_day_query, (account_id, days))
            tod_rows = {row[0]: (row[1], row[2]) for row in cur.fetchall()}

            cur.execute(pace_query, (account_id, days))
            pace_rows = {row[0]: (row[1], row[2]) for row in cur.fetchall()}

            cur.execute(hero_pool_query, (account_id, days))
            hero_rows = cur.fetchall()

            cur.execute(side_query, (account_id, days))
            side_rows = {row[0]: (row[1], row[2]) for row in cur.fetchall()}

            cur.execute(streak_query, (account_id, days))
            streak_count, streak_wins = cur.fetchone()

    insights = []

    # 1. Time-of-Day split
    day_eve = tod_rows.get("day_evening")
    late_night = tod_rows.get("late_night")
    if (
        day_eve
        and late_night
        and day_eve[0] >= MIN_INSIGHT_SAMPLE
        and late_night[0] >= MIN_INSIGHT_SAMPLE
    ):
        day_rate = round((day_eve[1] / day_eve[0]) * 100, 1)
        night_rate = round((late_night[1] / late_night[0]) * 100, 1)
        headline_rate = min(day_rate, night_rate)
        if day_rate == night_rate:
            headline_tone = "neutral"
        else:
            headline_tone = "win" if headline_rate >= 50 else "loss"
        insights.append(
            {
                "key": "time_of_day",
                "title": "Time-of-Day",
                "text": (
                    f"Day & Evening: {day_rate:.1f}% ({day_eve[0]}g) vs "
                    f"Late Night 11 PM-5 AM UTC: {night_rate:.1f}% ({late_night[0]}g)."
                ),
                "sample_size": day_eve[0] + late_night[0],
                "win_rate": headline_rate,
                "tone": headline_tone,
                "buckets": None,
            }
        )

    # 2. Game Pace Splits (<30m / 30-45m / 45m+)
    pace_defs = [
        ("fast", "<30m Fast"),
        ("mid", "30-45m Mid"),
        ("late", "45m+ Late"),
    ]
    pace_buckets = []
    pace_total = 0
    for key, label in pace_defs:
        count, wins = pace_rows.get(key, (0, 0))
        if count > 0:
            pace_total += count
            pace_buckets.append(
                {
                    "label": label,
                    "matches_played": count,
                    "wins": wins,
                    "losses": count - wins,
                    "win_rate": round((wins / count) * 100, 1),
                }
            )
    if pace_total >= MIN_INSIGHT_SAMPLE and len(pace_buckets) >= 2:
        best_bucket = max(pace_buckets, key=lambda b: b["win_rate"])
        insights.append(
            {
                "key": "game_pace",
                "title": "Game Pace Splits",
                "text": (
                    f"Strongest in {best_bucket['label']} matches at "
                    f"{best_bucket['win_rate']:.1f}% ({best_bucket['wins']}W-{best_bucket['losses']}L)."
                ),
                "sample_size": pace_total,
                "win_rate": best_bucket["win_rate"],
                "tone": "win" if best_bucket["win_rate"] >= 50 else "loss",
                "buckets": pace_buckets,
            }
        )

    # 3. Hero Pool Trap (>=5 matches and <45% win rate)
    trap_candidates = [
        row for row in hero_rows if row[1] >= 5 and float(row[3]) < 45.0
    ]
    climber_candidates = sorted(
        [row for row in hero_rows if row[1] >= 3],
        key=lambda r: (-float(r[3]), -r[2], -r[1]),
    )
    if trap_candidates:
        trap = trap_candidates[0]
        trap_name, trap_games, trap_wins, trap_wr = trap[0], trap[1], trap[2], float(trap[3])
        trap_text = (
            f"{trap_name} is draining win rate at {trap_wr:.1f}% "
            f"({trap_wins}W-{trap_games - trap_wins}L across {trap_games} games)."
        )
        if climber_candidates and climber_candidates[0][0] != trap_name:
            climber = climber_candidates[0]
            trap_text = (
                f"{trap_name} is draining win rate at {trap_wr:.1f}% "
                f"({trap_wins}W-{trap_games - trap_wins}L), while {climber[0]} "
                f"leads at {float(climber[3]):.1f}%."
            )
        insights.append(
            {
                "key": "hero_pool_trap",
                "title": "Hero Pool Trap",
                "text": trap_text,
                "sample_size": trap_games,
                "win_rate": trap_wr,
                "tone": "loss",
                "buckets": None,
            }
        )

    # 4. Radiant vs Dire
    radiant = side_rows.get("radiant")
    dire = side_rows.get("dire")
    if (
        radiant
        and dire
        and radiant[0] >= MIN_INSIGHT_SAMPLE
        and dire[0] >= MIN_INSIGHT_SAMPLE
    ):
        rad_rate = round((radiant[1] / radiant[0]) * 100, 1)
        dire_rate = round((dire[1] / dire[0]) * 100, 1)
        if rad_rate > dire_rate:
            side_text = (
                f"Radiant: {rad_rate:.1f}% ({radiant[0]}g) vs "
                f"Dire: {dire_rate:.1f}% ({dire[0]}g)."
            )
        elif dire_rate > rad_rate:
            side_text = (
                f"Dire: {dire_rate:.1f}% ({dire[0]}g) vs "
                f"Radiant: {rad_rate:.1f}% ({radiant[0]}g)."
            )
        else:
            side_text = (
                f"Radiant ({rad_rate:.1f}%, {radiant[0]}g) and Dire "
                f"({dire_rate:.1f}%, {dire[0]}g) are even."
            )
        insights.append(
            {
                "key": "side_split",
                "title": "Radiant vs Dire",
                "text": side_text,
                "sample_size": radiant[0] + dire[0],
                "win_rate": max(rad_rate, dire_rate),
                "tone": "neutral",
                "buckets": None,
            }
        )

    # 5. After 2 straight losses (PostgreSQL LAG window function)
    if streak_count >= MIN_INSIGHT_SAMPLE:
        streak_rate = round((streak_wins / streak_count) * 100, 1)
        insights.append(
            {
                "key": "after_two_losses",
                "title": "After 2 straight losses",
                "text": (
                    f"Next-game win rate is {streak_rate:.1f}% "
                    f"({streak_wins}W-{streak_count - streak_wins}L across {streak_count} games)."
                ),
                "sample_size": streak_count,
                "win_rate": streak_rate,
                "tone": "win" if streak_rate >= 50 else "loss",
                "buckets": None,
            }
        )

    return insights


def get_player_insights_breakdown(
    account_id: int,
    days: int | None = 90,
    mode: str = "all",
    tz: str = "UTC",
):
    tz_info = ZoneInfo(tz)
    tz_name = tz_info.key or "UTC"
    mode_sql = _mode_filter_sql(mode)
    pm_mode_sql = _mode_filter_sql(mode, alias="pm")
    pm_win_sql = _win_condition_sql(alias="pm")

    time_filter = ""
    pm_time_filter = ""
    window_params: tuple = ()
    if days is not None:
        time_filter = (
            "AND start_time >= EXTRACT(EPOCH FROM NOW() - (%s * INTERVAL '1 day'))"
        )
        pm_time_filter = (
            "AND pm.start_time >= EXTRACT(EPOCH FROM NOW() - (%s * INTERVAL '1 day'))"
        )
        window_params = (days,)

    calendar_days = min(days or 90, 90)
    today_local = datetime.now(tz_info).date()
    start_local = today_local - timedelta(days=calendar_days - 1)
    cal_start_ts = int(
        datetime.combine(start_local, time.min, tzinfo=tz_info).timestamp()
    )
    cal_end_ts = int(
        datetime.combine(
            today_local + timedelta(days=1),
            time.min,
            tzinfo=tz_info,
        ).timestamp()
    )

    summary_query = f"""
        SELECT
            COUNT(*) AS total_matches,
            COALESCE(SUM(CASE WHEN {WIN_CONDITION_SQL} THEN 1 ELSE 0 END), 0) AS wins
        FROM player_matches
        WHERE account_id = %s
          {mode_sql}
          {time_filter}
    """

    calendar_query = f"""
        SELECT
            (TO_TIMESTAMP(start_time) AT TIME ZONE %s)::DATE AS play_date,
            COUNT(*) AS matches_played,
            SUM(CASE WHEN {WIN_CONDITION_SQL} THEN 1 ELSE 0 END) AS wins
        FROM player_matches
        WHERE account_id = %s
          {mode_sql}
          AND start_time >= %s
          AND start_time < %s
        GROUP BY play_date
        ORDER BY play_date ASC
    """

    time_of_day_query = f"""
        WITH local_hours AS (
            SELECT
                EXTRACT(HOUR FROM TO_TIMESTAMP(start_time) AT TIME ZONE %s)::INTEGER AS local_hour,
                {WIN_CONDITION_SQL} AS is_win
            FROM player_matches
            WHERE account_id = %s
              {mode_sql}
              {time_filter}
        )
        SELECT
            CASE
                WHEN local_hour BETWEEN 5 AND 10 THEN 'morning'
                WHEN local_hour BETWEEN 11 AND 16 THEN 'afternoon'
                WHEN local_hour BETWEEN 17 AND 22 THEN 'evening'
                ELSE 'late_night'
            END AS tod_bucket,
            COUNT(*) AS matches_played,
            SUM(CASE WHEN is_win THEN 1 ELSE 0 END) AS wins
        FROM local_hours
        GROUP BY tod_bucket
    """

    pace_query = f"""
        SELECT
            CASE
                WHEN duration < 1800 THEN 'fast'
                WHEN duration < 2700 THEN 'mid'
                ELSE 'late'
            END AS pace_bucket,
            COUNT(*) AS matches_played,
            SUM(CASE WHEN {WIN_CONDITION_SQL} THEN 1 ELSE 0 END) AS wins,
            ROUND(AVG(duration))::INTEGER AS avg_duration_seconds
        FROM player_matches
        WHERE account_id = %s
          {mode_sql}
          {time_filter}
          AND duration IS NOT NULL
        GROUP BY pace_bucket
    """

    side_query = f"""
        SELECT
            CASE WHEN player_slot < 128 THEN 'radiant' ELSE 'dire' END AS side,
            COUNT(*) AS matches_played,
            SUM(CASE WHEN {WIN_CONDITION_SQL} THEN 1 ELSE 0 END) AS wins
        FROM player_matches
        WHERE account_id = %s
          {mode_sql}
          {time_filter}
        GROUP BY side
    """

    party_query = f"""
        SELECT
            CASE
                WHEN party_size = 1 THEN 'solo'
                WHEN party_size > 1 THEN 'party'
                ELSE 'unknown'
            END AS party_bucket,
            COUNT(*) AS matches_played,
            SUM(CASE WHEN {WIN_CONDITION_SQL} THEN 1 ELSE 0 END) AS wins
        FROM player_matches
        WHERE account_id = %s
          {mode_sql}
          {time_filter}
        GROUP BY party_bucket
    """

    modes_query = f"""
        SELECT
            COUNT(*) FILTER (WHERE lobby_type = 7) AS ranked_matches,
            COALESCE(SUM(CASE WHEN {WIN_CONDITION_SQL} THEN 1 ELSE 0 END) FILTER (WHERE lobby_type = 7), 0) AS ranked_wins,
            COUNT(*) FILTER (WHERE lobby_type = 0 AND COALESCE(game_mode, 0) <> 23) AS unranked_matches,
            COALESCE(SUM(CASE WHEN {WIN_CONDITION_SQL} THEN 1 ELSE 0 END) FILTER (WHERE lobby_type = 0 AND COALESCE(game_mode, 0) <> 23), 0) AS unranked_wins,
            COUNT(*) FILTER (WHERE game_mode = 23) AS turbo_matches,
            COALESCE(SUM(CASE WHEN {WIN_CONDITION_SQL} THEN 1 ELSE 0 END) FILTER (WHERE game_mode = 23), 0) AS turbo_wins
        FROM player_matches
        WHERE account_id = %s
          {time_filter}
    """

    # Compute LAG() across full account history (matching active mode) before filtering the outer window.
    streak_query = f"""
        WITH ordered_matches AS (
            SELECT
                start_time,
                match_id,
                {WIN_CONDITION_SQL} AS is_win
            FROM player_matches
            WHERE account_id = %s
              {mode_sql}
        ),
        with_prev AS (
            SELECT
                start_time,
                is_win,
                LAG(is_win, 1) OVER (ORDER BY start_time ASC, match_id ASC) AS prev_1,
                LAG(is_win, 2) OVER (ORDER BY start_time ASC, match_id ASC) AS prev_2
            FROM ordered_matches
        )
        SELECT
            CASE
                WHEN prev_1 = TRUE AND prev_2 = TRUE THEN 'after_2_wins'
                WHEN prev_1 = TRUE THEN 'after_1_win'
                WHEN prev_1 = FALSE AND prev_2 = FALSE THEN 'after_2_losses'
                WHEN prev_1 = FALSE THEN 'after_1_loss'
            END AS streak_bucket,
            COUNT(*) AS matches_played,
            SUM(CASE WHEN is_win THEN 1 ELSE 0 END) AS wins
        FROM with_prev
        WHERE prev_1 IS NOT NULL
          {time_filter}
        GROUP BY streak_bucket
    """

    hero_pool_query = f"""
        SELECT
            pm.hero_id,
            COALESCE(h.localized_name, 'Hero #' || pm.hero_id::TEXT) AS hero_name,
            h.image_url,
            h.primary_attr,
            COUNT(*) AS matches_played,
            SUM(CASE WHEN {pm_win_sql} THEN 1 ELSE 0 END) AS wins
        FROM player_matches pm
        LEFT JOIN heroes h ON h.hero_id = pm.hero_id
        WHERE pm.account_id = %s
          {pm_mode_sql}
          {pm_time_filter}
        GROUP BY pm.hero_id, h.localized_name, h.image_url, h.primary_attr
    """

    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(summary_query, (account_id, *window_params))
            summary_row = cur.fetchone() or (0, 0)

            cur.execute(calendar_query, (tz_name, account_id, cal_start_ts, cal_end_ts))
            cal_map = {
                (row[0].isoformat() if isinstance(row[0], date) else str(row[0])): (
                    int(row[1]),
                    int(row[2]),
                )
                for row in cur.fetchall()
            }

            cur.execute(time_of_day_query, (tz_name, account_id, *window_params))
            tod_map = {row[0]: (int(row[1]), int(row[2])) for row in cur.fetchall()}

            cur.execute(pace_query, (account_id, *window_params))
            pace_map = {
                row[0]: (int(row[1]), int(row[2]), row[3]) for row in cur.fetchall()
            }

            cur.execute(side_query, (account_id, *window_params))
            side_map = {row[0]: (int(row[1]), int(row[2])) for row in cur.fetchall()}

            cur.execute(party_query, (account_id, *window_params))
            party_map = {row[0]: (int(row[1]), int(row[2])) for row in cur.fetchall()}

            cur.execute(modes_query, (account_id, *window_params))
            modes_row = cur.fetchone() or (0, 0, 0, 0, 0, 0)

            cur.execute(streak_query, (account_id, *window_params))
            streak_map = {row[0]: (int(row[1]), int(row[2])) for row in cur.fetchall()}

            cur.execute(hero_pool_query, (account_id, *window_params))
            hero_rows = cur.fetchall()

    total_matches = int(summary_row[0])
    total_wins = int(summary_row[1])
    total_losses = total_matches - total_wins
    summary = {
        "total_matches": total_matches,
        "wins": total_wins,
        "losses": total_losses,
        "win_rate": round((total_wins / total_matches) * 100, 1)
        if total_matches > 0
        else 0.0,
    }

    activity_calendar = []
    for offset in range(calendar_days):
        day_iso = (start_local + timedelta(days=offset)).isoformat()
        count, wins = cal_map.get(day_iso, (0, 0))
        activity_calendar.append(
            {
                "date": day_iso,
                "matches_played": count,
                "wins": wins,
                "losses": count - wins,
                "win_rate": _calc_win_rate(wins, count),
            }
        )

    tod_defs = [
        ("morning", "Morning", "05:00-10:59"),
        ("afternoon", "Afternoon", "11:00-16:59"),
        ("evening", "Evening", "17:00-22:59"),
        ("late_night", "Late Night", "23:00-04:59"),
    ]
    time_of_day = []
    for key, label, hours_label in tod_defs:
        count, wins = tod_map.get(key, (0, 0))
        time_of_day.append(
            {
                "key": key,
                "label": label,
                "hours_label": hours_label,
                "matches_played": count,
                "wins": wins,
                "losses": count - wins,
                "win_rate": _calc_win_rate(wins, count),
            }
        )

    pace_defs = [
        ("fast", "<30m"),
        ("mid", "30-45m"),
        ("late", "45m+"),
    ]
    game_pace = []
    for key, label in pace_defs:
        count, wins, avg_dur = pace_map.get(key, (0, 0, None))
        game_pace.append(
            {
                "key": key,
                "label": label,
                "matches_played": count,
                "wins": wins,
                "losses": count - wins,
                "win_rate": _calc_win_rate(wins, count),
                "avg_duration_seconds": int(avg_dur)
                if count > 0 and avg_dur is not None
                else None,
            }
        )

    def _split_item(key: str, label: str, count: int, wins: int) -> dict:
        return {
            "key": key,
            "label": label,
            "matches_played": count,
            "wins": wins,
            "losses": count - wins,
            "win_rate": _calc_win_rate(wins, count),
        }

    rad_count, rad_wins = side_map.get("radiant", (0, 0))
    dire_count, dire_wins = side_map.get("dire", (0, 0))
    solo_count, solo_wins = party_map.get("solo", (0, 0))
    party_count, party_wins = party_map.get("party", (0, 0))
    unknown_party_count, _ = party_map.get("unknown", (0, 0))

    lobby_splits = {
        "side": [
            _split_item("radiant", "Radiant", rad_count, rad_wins),
            _split_item("dire", "Dire", dire_count, dire_wins),
        ],
        "party": {
            "solo": _split_item("solo", "Solo", solo_count, solo_wins),
            "party": _split_item("party", "Party", party_count, party_wins),
            "unknown_matches": unknown_party_count,
        },
        "modes": [
            _split_item("ranked", "Ranked", int(modes_row[0]), int(modes_row[1])),
            _split_item("unranked", "Unranked", int(modes_row[2]), int(modes_row[3])),
            _split_item("turbo", "Turbo", int(modes_row[4]), int(modes_row[5])),
        ],
    }

    streak_defs = [
        ("after_2_wins", "After 2 wins"),
        ("after_1_win", "After 1 win"),
        ("after_1_loss", "After 1 loss"),
        ("after_2_losses", "After 2 losses"),
    ]
    streak_outcomes = []
    for key, label in streak_defs:
        count, wins = streak_map.get(key, (0, 0))
        streak_outcomes.append(_split_item(key, label, count, wins))

    parsed_heroes = []
    for row in hero_rows:
        matches_played = int(row[4])
        wins = int(row[5])
        losses = matches_played - wins
        raw_wr = (wins / matches_played) * 100.0 if matches_played > 0 else 0.0
        parsed_heroes.append(
            (
                raw_wr,
                {
                    "hero_id": int(row[0]),
                    "hero_name": row[1],
                    "hero_image": row[2],
                    "primary_attr": row[3],
                    "matches_played": matches_played,
                    "wins": wins,
                    "losses": losses,
                    "net_wins": wins - losses,
                    "win_rate": round(raw_wr, 1),
                },
            )
        )

    climbers = [
        item
        for raw_wr, item in sorted(
            (
                entry
                for entry in parsed_heroes
                if entry[1]["matches_played"] >= 3 and entry[0] >= 55.0
            ),
            key=lambda entry: (
                -entry[1]["net_wins"],
                -entry[0],
                -entry[1]["matches_played"],
                entry[1]["hero_id"],
            ),
        )[:5]
    ]
    traps = [
        item
        for raw_wr, item in sorted(
            (
                entry
                for entry in parsed_heroes
                if entry[1]["matches_played"] >= 5 and entry[0] < 45.0
            ),
            key=lambda entry: (
                -entry[1]["matches_played"],
                entry[0],
                entry[1]["hero_id"],
            ),
        )[:5]
    ]

    return {
        "account_id": account_id,
        "mode": mode,
        "window_days": days,
        "tz": tz_name,
        "summary": summary,
        "activity_calendar": activity_calendar,
        "time_of_day": time_of_day,
        "game_pace": game_pace,
        "lobby_splits": lobby_splits,
        "streak_outcomes": streak_outcomes,
        "hero_pool": {
            "climbers": climbers,
            "traps": traps,
        },
    }


def get_player_matches(
    account_id: int,
    mode: str = "all",
    result: str = "all",
    side: str = "all",
    party: str = "all",
    hero_id: int | None = None,
    days: int | None = 90,
    sort_by: str = "date",
    sort_dir: str = "desc",
    limit: int = 25,
    offset: int = 0,
):
    pm_mode_sql = _mode_filter_sql(mode, alias="pm")
    pm_win_sql = _win_condition_sql(alias="pm")
    if result not in VALID_MATCH_RESULTS:
        raise ValueError(f"Unsupported result filter: {result}")
    if side not in VALID_MATCH_SIDES:
        raise ValueError(f"Unsupported side filter: {side}")
    if party not in VALID_MATCH_PARTIES:
        raise ValueError(f"Unsupported party filter: {party}")

    direction_sql = SORT_DIR_SQL.get(sort_dir)
    if direction_sql is None:
        raise ValueError(f"Unsupported sort direction: {sort_dir}")
    sort_expr = MATCH_SORT_EXPR_SQL.get(sort_by)
    if sort_expr is None:
        raise ValueError(f"Unsupported match sort metric: {sort_by}")

    if sort_by == "date":
        order_by_sql = f"{sort_expr} {direction_sql}, pm.match_id {direction_sql}"
    else:
        order_by_sql = (
            f"{sort_expr} {direction_sql} NULLS LAST, "
            "pm.start_time DESC, pm.match_id DESC"
        )

    conditions = ["pm.account_id = %s"]
    params: list = [account_id]

    if days is not None:
        conditions.append(
            "pm.start_time >= EXTRACT(EPOCH FROM NOW() - (%s * INTERVAL '1 day'))"
        )
        params.append(days)

    if pm_mode_sql:
        conditions.append(pm_mode_sql.removeprefix("AND ").strip())

    if result == "win":
        conditions.append(pm_win_sql)
    elif result == "loss":
        conditions.append(f"NOT ({pm_win_sql})")

    if side == "radiant":
        conditions.append("pm.player_slot < 128")
    elif side == "dire":
        conditions.append("pm.player_slot >= 128")

    if party == "solo":
        conditions.append("pm.party_size = 1")
    elif party == "party":
        conditions.append("pm.party_size > 1")

    if hero_id is not None:
        conditions.append("pm.hero_id = %s")
        params.append(hero_id)

    where_sql = " AND ".join(conditions)

    count_query = f"""
        SELECT COUNT(*)
        FROM player_matches pm
        WHERE {where_sql}
    """

    rows_query = f"""
        SELECT
            pm.match_id,
            pm.hero_id,
            COALESCE(h.localized_name, 'Hero #' || pm.hero_id::TEXT) AS hero_name,
            h.image_url,
            h.primary_attr,
            pm.player_slot,
            {pm_win_sql} AS is_win,
            pm.start_time,
            pm.duration,
            pm.lobby_type,
            pm.game_mode,
            pm.kills,
            pm.deaths,
            pm.assists,
            pm.party_size
        FROM player_matches pm
        LEFT JOIN heroes h ON h.hero_id = pm.hero_id
        WHERE {where_sql}
        ORDER BY {order_by_sql}
        LIMIT %s OFFSET %s
    """

    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(count_query, tuple(params))
            total = int(cur.fetchone()[0])

            if total == 0 or offset >= total:
                return total, []

            cur.execute(rows_query, tuple([*params, limit, offset]))
            rows = cur.fetchall()

    matches = []
    for row in rows:
        player_slot = int(row[5])
        is_win = bool(row[6])
        start_time = int(row[7])
        lobby_type = row[9]
        game_mode = row[10]
        kills = row[11]
        deaths = row[12]
        assists = row[13]
        party_size = row[14]

        kda = None
        if kills is not None and deaths is not None and assists is not None:
            kda = round((kills + assists) / max(deaths, 1), 2)

        is_party = None
        if party_size is not None:
            is_party = party_size > 1

        matches.append(
            {
                "match_id": int(row[0]),
                "hero_id": int(row[1]),
                "hero_name": row[2],
                "hero_image": row[3],
                "primary_attr": row[4],
                "player_slot": player_slot,
                "side": "radiant" if player_slot < 128 else "dire",
                "is_win": is_win,
                "result": "win" if is_win else "loss",
                "start_time": start_time,
                "played_at": datetime.fromtimestamp(start_time, tz=timezone.utc),
                "duration_seconds": row[8],
                "lobby_type": lobby_type,
                "game_mode": game_mode,
                "mode_label": _classify_mode_label(lobby_type, game_mode),
                "party_size": party_size,
                "is_party": is_party,
                "kills": kills,
                "deaths": deaths,
                "assists": assists,
                "kda": kda,
            }
        )

    return total, matches
