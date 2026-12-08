from fastapi import FastAPI
from api import fetch_match_history
from heroes import fetch_hero_names, fetch_hero_image
from analytics import (
    calculate_win_rate,
    filter_recent_matches,
    get_best_hero_of_week
    )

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

    recent_matches = fetch_match_history(
        account_id,
        limit=None,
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

        