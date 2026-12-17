
from database import get_connection


def load_matches(account_id, matches):
    inserted_count = 0

    with get_connection() as conn:
        with conn.cursor() as cur:
            
            cur.execute("""
                SELECT
                current_database(),
                current_schema(),
                current_setting('search_path'),
                to_regclass('public.player_matches')
            """)

            print("Database connection:", cur.fetchone())
            
            for match in matches:
                cur.execute(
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
                    (
                        account_id,
                        match["match_id"],
                        match["hero_id"],
                        match["player_slot"],
                        match["radiant_win"],
                        match["start_time"],
                        match.get("duration")
                    )
                )

                inserted_count += cur.rowcount

    return inserted_count
