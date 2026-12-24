from database import get_connection

WIN_CONDITION_SQL = (
    "((player_slot < 128 AND radiant_win = TRUE) "
    "OR (player_slot >= 128 AND radiant_win = FALSE))"
)

MIN_INSIGHT_SAMPLE = 3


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


def get_player_summary(account_id: int):
    summary_query = f"""
        WITH recent_20 AS (
            SELECT player_slot, radiant_win, duration
            FROM player_matches
            WHERE account_id = %s
            ORDER BY start_time DESC, match_id DESC
            LIMIT 20
        ),
        recent_agg AS (
            SELECT
                COUNT(*) AS total_matches,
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
              AND start_time >= EXTRACT(EPOCH FROM NOW() - INTERVAL '7 days')
        ),
        stored_agg AS (
            SELECT COUNT(*) AS stored_matches
            FROM player_matches
            WHERE account_id = %s
        )
        SELECT
            recent_agg.total_matches,
            recent_agg.win_rate,
            recent_agg.avg_duration_seconds,
            weekly_agg.weekly_matches,
            weekly_agg.weekly_win_rate,
            stored_agg.stored_matches,
            ps.last_synced_at
        FROM recent_agg
        CROSS JOIN weekly_agg
        CROSS JOIN stored_agg
        LEFT JOIN player_syncs ps ON ps.account_id = %s
    """

    best_hero_query = f"""
        WITH weekly_heroes AS (
            SELECT
                pm.hero_id,
                COUNT(*) AS matches_played,
                SUM(CASE WHEN {WIN_CONDITION_SQL} THEN 1 ELSE 0 END) AS wins
            FROM player_matches pm
            WHERE pm.account_id = %s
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
                (account_id, account_id, account_id, account_id),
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

    return {
        "account_id": account_id,
        "total_matches": row[0],
        "win_rate": float(row[1]),
        "avg_duration_seconds": row[2],
        "weekly_matches": row[3],
        "weekly_win_rate": float(row[4]),
        "stored_matches": row[5],
        "last_synced_at": row[6],
        "best_hero": best_hero,
    }


def get_weekly_trends(account_id: int, days: int = 90):
    query = f"""
        WITH weekly_stats AS (
            SELECT
                DATE_TRUNC('week', TO_TIMESTAMP(start_time))::DATE AS week_start,
                COUNT(*) AS matches_played,
                SUM(CASE WHEN {WIN_CONDITION_SQL} THEN 1 ELSE 0 END) AS wins
            FROM player_matches
            WHERE account_id = %s
              AND start_time >= EXTRACT(EPOCH FROM NOW() - (%s * INTERVAL '1 day'))
            GROUP BY week_start
        )
        SELECT
            week_start,
            matches_played,
            wins,
            matches_played - wins AS losses,
            ROUND((wins::NUMERIC / NULLIF(matches_played, 0)) * 100, 2) AS win_rate
        FROM weekly_stats
        ORDER BY week_start ASC
    """

    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(query, (account_id, days))
            rows = cur.fetchall()

    return [
        {
            "week_start": row[0].isoformat(),
            "matches_played": row[1],
            "wins": row[2],
            "losses": row[3],
            "win_rate": float(row[4]),
        }
        for row in rows
    ]


def get_hero_performance(
    account_id: int,
    days: int | None = 7,
    min_matches: int = 3,
    limit: int | None = None,
):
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
        WITH hero_stats AS (
            SELECT
                pm.hero_id,
                COUNT(*) AS matches_played,
                SUM(CASE WHEN {WIN_CONDITION_SQL} THEN 1 ELSE 0 END) AS wins
            FROM player_matches pm
            WHERE pm.account_id = %s
              {time_filter}
            GROUP BY pm.hero_id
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
            (hs.matches_played >= %s) AS qualified
        FROM hero_stats hs
        LEFT JOIN heroes h ON h.hero_id = hs.hero_id
        ORDER BY
            qualified DESC,
            win_rate DESC,
            hs.wins DESC,
            hs.matches_played DESC,
            hs.hero_id ASC
        {limit_clause}
    """

    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(query, tuple(params))
            rows = cur.fetchall()

    return [
        {
            "hero_id": row[0],
            "hero_name": row[1],
            "hero_image": row[2],
            "primary_attr": row[3],
            "matches_played": row[4],
            "wins": row[5],
            "losses": row[6],
            "win_rate": float(row[7]),
            "qualified": bool(row[8]),
        }
        for row in rows
    ]


def get_player_insights(account_id: int, days: int = 90):
    side_query = f"""
        SELECT
            CASE WHEN player_slot < 128 THEN 'radiant' ELSE 'dire' END AS side,
            COUNT(*) AS matches_played,
            SUM(CASE WHEN {WIN_CONDITION_SQL} THEN 1 ELSE 0 END) AS wins
        FROM player_matches
        WHERE account_id = %s
          AND start_time >= EXTRACT(EPOCH FROM NOW() - (%s * INTERVAL '1 day'))
        GROUP BY side
    """

    long_games_query = f"""
        SELECT
            COUNT(*) AS matches_played,
            COALESCE(SUM(CASE WHEN {WIN_CONDITION_SQL} THEN 1 ELSE 0 END), 0) AS wins
        FROM player_matches
        WHERE account_id = %s
          AND start_time >= EXTRACT(EPOCH FROM NOW() - (%s * INTERVAL '1 day'))
          AND duration IS NOT NULL
          AND duration >= 2700
    """

    streak_query = f"""
        WITH ordered_matches AS (
            SELECT
                start_time,
                match_id,
                {WIN_CONDITION_SQL} AS is_win
            FROM player_matches
            WHERE account_id = %s
              AND start_time >= EXTRACT(EPOCH FROM NOW() - (%s * INTERVAL '1 day'))
        ),
        with_prev AS (
            SELECT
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
    """

    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(side_query, (account_id, days))
            side_rows = {row[0]: (row[1], row[2]) for row in cur.fetchall()}

            cur.execute(long_games_query, (account_id, days))
            long_count, long_wins = cur.fetchone()

            cur.execute(streak_query, (account_id, days))
            streak_count, streak_wins = cur.fetchone()

    insights = []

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
                f"You win more as Radiant ({rad_rate:.1f}% across {radiant[0]} games) "
                f"than Dire ({dire_rate:.1f}% across {dire[0]} games)."
            )
        elif dire_rate > rad_rate:
            side_text = (
                f"You win more as Dire ({dire_rate:.1f}% across {dire[0]} games) "
                f"than Radiant ({rad_rate:.1f}% across {radiant[0]} games)."
            )
        else:
            side_text = (
                f"Your Radiant ({rad_rate:.1f}%, {radiant[0]} games) and Dire "
                f"({dire_rate:.1f}%, {dire[0]} games) win rates are even."
            )
        insights.append(
            {
                "key": "side_split",
                "title": "Radiant vs Dire",
                "text": side_text,
                "sample_size": radiant[0] + dire[0],
                "win_rate": max(rad_rate, dire_rate),
                "tone": "neutral",
            }
        )

    if long_count >= MIN_INSIGHT_SAMPLE:
        long_rate = round((long_wins / long_count) * 100, 1)
        insights.append(
            {
                "key": "long_games",
                "title": "Late games (45+ min)",
                "text": (
                    f"Games lasting 45+ minutes: {long_rate:.1f}% win rate "
                    f"({long_wins}W-{long_count - long_wins}L across {long_count} games)."
                ),
                "sample_size": long_count,
                "win_rate": long_rate,
                "tone": "win" if long_rate >= 50 else "loss",
            }
        )

    if streak_count >= MIN_INSIGHT_SAMPLE:
        streak_rate = round((streak_wins / streak_count) * 100, 1)
        insights.append(
            {
                "key": "after_two_losses",
                "title": "After 2 straight losses",
                "text": (
                    f"After 2 losses in a row: {streak_rate:.1f}% win rate "
                    f"({streak_wins}W-{streak_count - streak_wins}L across {streak_count} games)."
                ),
                "sample_size": streak_count,
                "win_rate": streak_rate,
                "tone": "win" if streak_rate >= 50 else "loss",
            }
        )

    return insights
