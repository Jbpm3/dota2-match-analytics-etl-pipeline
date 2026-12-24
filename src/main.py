from api import fetch_all_matches, fetch_match_history
from analytics import (
    calculate_hero_stats,
    calculate_win_rate,
    get_best_hero_of_week,
)
from database import ensure_schema
from display import (
    print_best_hero,
    print_hero_stats,
    print_match_history,
)
from heroes import fetch_hero_names, sync_heroes_if_stale
from load import load_matches


def main():
    acc_id = 909467283

    ensure_schema()
    sync_heroes_if_stale()

    page_1 = fetch_match_history(acc_id, limit=10, offset=0)
    page_2 = fetch_match_history(acc_id, limit=10, offset=10)

    print("Page 1:", len(page_1))
    print("Page 2:", len(page_2))

    test_matches = fetch_all_matches(acc_id, days=90)
    print(f"Total retrieved: {len(test_matches)}")

    match_ids = [match["match_id"] for match in test_matches]
    print(f"Unique match IDs: {len(set(match_ids))}")

    sync_result = load_matches(acc_id, test_matches, window_days=90)
    print(
        f"New matches inserted into PostgreSQL: {sync_result['inserted_matches']} "
        f"(total stored: {sync_result['stored_matches']})"
    )

    weekly_matches = fetch_all_matches(acc_id, days=7)
    print(f"Paginated weekly matches: {len(weekly_matches)}")

    if page_1:
        print("First page match:", page_1[0]["match_id"])
    if page_2:
        print("Second page match:", page_2[0]["match_id"])

    matches = fetch_match_history(acc_id, limit=20)
    hero_names = fetch_hero_names()

    print(f"Total matches: {len(matches)}")
    print_match_history(matches, hero_names)

    win_rate = calculate_win_rate(matches)
    print(f"Win Rate: {win_rate:.2f}%")

    hero_stats = calculate_hero_stats(matches)
    print_hero_stats(hero_stats, hero_names)

    weekly_win_rate = calculate_win_rate(weekly_matches)
    weekly_hero_stats = calculate_hero_stats(weekly_matches)
    best_hero = get_best_hero_of_week(weekly_matches)

    print(f"Matches in the last 7 days: {len(weekly_matches)}")
    print(f"Weekly Win Rate: {weekly_win_rate:.2f}%")
    print_hero_stats(
        weekly_hero_stats,
        hero_names,
        title="WEEKLY HERO PERFORMANCE",
    )
    print_best_hero(best_hero, hero_names)


if __name__ == "__main__":
    main()
