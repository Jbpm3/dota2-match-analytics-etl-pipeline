from analytics import get_match_result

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
        
def print_best_hero(best_hero,hero_names):
    if best_hero is None:
        print("No qualified heroes this week.")
        return
    
    hero_id, stats = best_hero
    
    hero_name = hero_names.get(hero_id,"Unknown Hero")
    
    print("=== BEST HERO OF THE WEEK ===")
    
    print(f"Hero: {hero_name}")
    print(f"Matches Played: {stats['matches_played']}")
    print(f"Wins: {stats['wins']}")
    print(f"Win Rate: {stats['win_rate']:.2f}%")