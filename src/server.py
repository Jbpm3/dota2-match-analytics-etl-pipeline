from fastapi import FastAPI
from api import fetch_match_history, fetch_all_matches
from heroes import fetch_hero_names, fetch_hero_image
from analytics import (
    calculate_win_rate,
    filter_recent_matches,
    get_best_hero_of_week
    )
from database import get_connection

app = FastAPI()

@app.get("/health")
def health_check():
    return {"status": "ok"}

@app.get("/api/players/{account_id}/summary")
def get_player_summary(account_id: int):
    matches = fetch_match_history(account_id, limit=20)

    win_rate = calculate_win_rate(matches)

    player_summary = {
        "account_id": account_id,
        "total_matches": len(matches),
        "win_rate": round(win_rate, 2)
    }

    recent_matches = fetch_all_matches(
        account_id,
        days=7
    )
    weekly_win_rate = calculate_win_rate(recent_matches)

    player_summary.update({
        "weekly_matches": len(recent_matches),
        "weekly_win_rate": round(weekly_win_rate, 2)
    })

    best_hero = get_best_hero_of_week(recent_matches)

    if best_hero is not None:
        hero_id, stats = best_hero
        hero_image = fetch_hero_image(hero_id)

        hero_names = fetch_hero_names()
        hero_name = hero_names.get(hero_id, "Unknown Hero")

        player_summary["best_hero"] = {
            "hero_id": hero_id,
            "hero_name": hero_name,
            "hero_image": hero_image,
            "matches_played": stats["matches_played"],
            "wins": stats["wins"],
            "win_rate": round(stats["win_rate"], 2)
        }
    else:
        player_summary["best_hero"] = None

    return player_summary

@app.get("/api/players/{account_id}/heroes")
def get_hero_performance(account_id: int):

    query = """
        WITH hero_stats AS (
            SELECT
                hero_id,
                COUNT(*) AS matches_played,
                SUM(
                    CASE
                        WHEN (player_slot < 128 AND radiant_win = TRUE)
                          OR (player_slot >= 128 AND radiant_win = FALSE)
                        THEN 1
                        ELSE 0
                    END
                ) AS wins
            FROM player_matches
            WHERE account_id = %s
            GROUP BY hero_id
        )
        SELECT
            hero_id,
            matches_played,
            wins,
            matches_played - wins AS losses,
            ROUND(
                (wins::NUMERIC / NULLIF(matches_played, 0)) * 100,
                2
            ) AS win_rate
        FROM hero_stats
        ORDER BY matches_played DESC;
    """

    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(query, (account_id,))
            results = cur.fetchall()

    heroes = []

    for row in results:
        heroes.append({
            "hero_id": row[0],
            "matches_played": row[1],
            "wins": row[2],
            "losses": row[3],
            "win_rate": float(row[4])
        })

    return {
        "account_id": account_id,
        "heroes": heroes
    }