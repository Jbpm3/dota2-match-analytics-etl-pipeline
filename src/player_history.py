import requests
from heroes import fetch_hero_names
from datetime import datetime, timedelta, timezone

from analytics import(
    get_match_result,
    calculate_win_rate,
    calculate_hero_stats,
    filter_recent_matches,
)

def fetch_match_history(acc_id,limit = 20):
    url = f"https://api.opendota.com/api/players/{acc_id}/matches"
    
    params = {"limit":limit}
    
    response = requests.get(url, params=params, timeout=15)
    response.raise_for_status()
    
    return response.json()

def print_match_history(matches, hero_names):
    for num, match in enumerate(matches, start=1):
        result = get_match_result(match)
    
        hero_id = match["hero_id"]
        hero_name = hero_names.get(hero_id, "Unknown Hero")
    
        print(f"{num}. Match ID: {match['match_id']} | Hero : {hero_name} | "
          f"Result: {result}")
        


def print_hero_stats(hero_stats, hero_names, title="HERO PERFORMANCE"):
    
    print(f"\n=== {title} ===")
    
    for hero_id, stats in hero_stats.items():
        hero_name = hero_names.get(hero_id, "Unknown Hero")

        matches = stats["matches"]
        wins = stats["wins"]
        win_rate = stats["win_rate"]
        
        print(f"{hero_name} | Matches: {matches} | Wins: {wins} | Win Rate: {win_rate:.2f}%")
        

# def get_best_hero(hero_stats,min_matchs = 3):
#     best_hero_id = None
#     best_win_rate = -1
    
#     for hero_id, stats in hero_stats.items():
        

def main():
    acc_id = 909467283
    
    matches = fetch_match_history(acc_id, limit = 100)
    
    hero_names = fetch_hero_names()
    
    print(f"Total matches: {len(matches)}")
    
    print_match_history(matches, hero_names)
    
    win_rate = calculate_win_rate(matches)
    
    print(f"Win Rate: {win_rate:.2f}%")
    
    hero_stats = calculate_hero_stats(matches)
    
    print_hero_stats(hero_stats,hero_names)
    
    recent_matches = filter_recent_matches(matches, days = 7)
    
    print(f"Matches in the last 7 days: {len(recent_matches)}")
    
    weekly_win_rate = calculate_win_rate(recent_matches)
    
    print(f"Weekly Win Rate: {weekly_win_rate:.2f}%")
    
    print("\n=== WEEKLY HERO PERFORMANCE ===")
    
    weekly_hero_stats = calculate_hero_stats(recent_matches)
    
    print_hero_stats(weekly_hero_stats,hero_names,title="WEEKLY HERO PERFORMANCE")
    
if __name__ == "__main__":
    main()