from datetime import datetime, timedelta, timezone

def get_match_result(match):
    is_radiant = match["player_slot"] < 128
    radiant_win = match["radiant_win"]
    
    return "Win" if is_radiant == radiant_win else "Loss"


def calculate_win_rate(matches):
    wins = 0
    
    if not matches:
        return 0.0
    
    for match in matches:
        results = get_match_result(match)
        if results == "Win":
            wins += 1

    win_rate = (wins / len(matches)) * 100
    
    return win_rate


def calculate_hero_stats(matches):
    hero_stats = {}

    for match in matches:
        hero_id = match["hero_id"]

        if hero_id not in hero_stats:
            hero_stats[hero_id] = {
                "matches": 0,
                "wins": 0
            }

        hero_stats[hero_id]["matches"] += 1

        if get_match_result(match) == "Win":
            hero_stats[hero_id]["wins"] += 1

    for hero_id, stats in hero_stats.items():
        stats["win_rate"] = (stats["wins"] / stats["matches"]) * 100

    return hero_stats


def filter_recent_matches(matches, days=7):
    cutoff = datetime.now(timezone.utc) - timedelta(days=days)
    cutoff_timestamp = cutoff.timestamp()

    recent_matches = []

    for match in matches:
        # Checks whether match["start_time"]
        # is greater than or equal to cutoff_timestamp
        if match["start_time"] >= cutoff_timestamp:
            recent_matches.append(match)

    return recent_matches

def get_best_hero_of_week(weekly_matches):
    hero_stats = {}
    
    for match in weekly_matches:
        hero_id = match["hero_id"]
        
        if hero_id not in hero_stats:
            hero_stats[hero_id] = {
                "matches_played": 0,
                "wins": 0
            }
            
        hero_stats[hero_id]["matches_played"] += 1
        
        if get_match_result(match) == "Win":
            hero_stats[hero_id]["wins"] += 1
            
    for hero_id, stats in hero_stats.items():
        stats["win_rate"] = (
            stats["wins"] / stats["matches_played"]
        ) * 100
        
    qualified_heroes = {}
    
    for hero_id, stats in hero_stats.items():
        if stats["matches_played"] >= 3:
            qualified_heroes[hero_id] = stats
            
    if not qualified_heroes:
        return None
    else:
        best_hero = max(
            qualified_heroes.items(),
            key=lambda item: (
            item[1]["win_rate"],
            item[1]["wins"]
            )
        )
    return best_hero