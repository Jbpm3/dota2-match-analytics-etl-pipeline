from database import get_connection


def load_matches(account_id, matches, window_days=90):
    rows = [
        (
            account_id,
            match["match_id"],
            match["hero_id"],
            match["player_slot"],
            match["radiant_win"],
            match["start_time"],
            match.get("duration"),
        )
        for match in matches
    ]

    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT COUNT(*) FROM player_matches WHERE account_id = %s",
                (account_id,),
            )
            before_count = cur.fetchone()[0]

            if rows:
                cur.executemany(
                    """
                    INSERT INTO player_matches (
                        account_id,
                        match_id,
                        hero_id,
                        player_slot,
                        radiant_win,
                        start_time,
                        duration
                    )
                    VALUES (%s, %s, %s, %s, %s, %s, %s)
                    ON CONFLICT (account_id, match_id) DO NOTHING
                    """,
                    rows,
                )

            cur.execute(
                "SELECT COUNT(*) FROM player_matches WHERE account_id = %s",
                (account_id,),
            )
            after_count = cur.fetchone()[0]

            cur.execute(
                """
                INSERT INTO player_syncs (
                    account_id,
                    last_synced_at,
                    matches_synced,
                    window_days
                )
                VALUES (%s, NOW(), %s, %s)
                ON CONFLICT (account_id) DO UPDATE SET
                    last_synced_at = NOW(),
                    matches_synced = EXCLUDED.matches_synced,
                    window_days = EXCLUDED.window_days
                RETURNING last_synced_at
                """,
                (account_id, len(rows), window_days),
            )
            last_synced_at = cur.fetchone()[0]

    return {
        "inserted_matches": after_count - before_count,
        "fetched_matches": len(rows),
        "stored_matches": after_count,
        "last_synced_at": last_synced_at,
    }
