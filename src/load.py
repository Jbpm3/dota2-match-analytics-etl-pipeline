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
            match.get("lobby_type"),
            match.get("game_mode"),
            match.get("kills"),
            match.get("deaths"),
            match.get("assists"),
            match.get("party_size"),
        )
        for match in matches
    ]

    with get_connection() as conn:
        with conn.cursor() as cur:
            inserted_matches = 0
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
                        duration,
                        lobby_type,
                        game_mode,
                        kills,
                        deaths,
                        assists,
                        party_size
                    )
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                    ON CONFLICT (account_id, match_id) DO UPDATE SET
                        duration = COALESCE(EXCLUDED.duration, player_matches.duration),
                        lobby_type = COALESCE(EXCLUDED.lobby_type, player_matches.lobby_type),
                        game_mode = COALESCE(EXCLUDED.game_mode, player_matches.game_mode),
                        kills = COALESCE(EXCLUDED.kills, player_matches.kills),
                        deaths = COALESCE(EXCLUDED.deaths, player_matches.deaths),
                        assists = COALESCE(EXCLUDED.assists, player_matches.assists),
                        party_size = COALESCE(EXCLUDED.party_size, player_matches.party_size)
                    RETURNING (xmax = 0)
                    """,
                    rows,
                    returning=True,
                )
                while True:
                    result_row = cur.fetchone()
                    if result_row and result_row[0]:
                        inserted_matches += 1
                    if not cur.nextset():
                        break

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
        "inserted_matches": inserted_matches,
        "fetched_matches": len(rows),
        "stored_matches": after_count,
        "last_synced_at": last_synced_at,
    }


def upsert_player_profile(account_id, profile):
    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO player_profiles (
                    account_id,
                    persona_name,
                    avatar_url,
                    profile_url,
                    rank_tier,
                    leaderboard_rank,
                    estimated_mmr,
                    updated_at
                )
                VALUES (%s, %s, %s, %s, %s, %s, %s, NOW())
                ON CONFLICT (account_id) DO UPDATE SET
                    persona_name = EXCLUDED.persona_name,
                    avatar_url = EXCLUDED.avatar_url,
                    profile_url = EXCLUDED.profile_url,
                    rank_tier = EXCLUDED.rank_tier,
                    leaderboard_rank = EXCLUDED.leaderboard_rank,
                    estimated_mmr = EXCLUDED.estimated_mmr,
                    updated_at = NOW()
                """,
                (
                    account_id,
                    profile.get("persona_name"),
                    profile.get("avatar_url"),
                    profile.get("profile_url"),
                    profile.get("rank_tier"),
                    profile.get("leaderboard_rank"),
                    profile.get("estimated_mmr"),
                ),
            )
