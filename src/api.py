import requests


def search_players(query, limit=8):
    url = "https://api.opendota.com/api/search"
    response = requests.get(url, params={"q": query}, timeout=10)
    response.raise_for_status()
    data = response.json()
    if not isinstance(data, list):
        return []

    results = []
    for item in data:
        if not isinstance(item, dict):
            continue
        account_id = item.get("account_id")
        if not isinstance(account_id, int):
            continue
        persona_name = item.get("personaname")
        results.append(
            {
                "account_id": account_id,
                "persona_name": str(persona_name).strip()
                if persona_name
                else f"Account #{account_id}",
                "avatar_url": item.get("avatarfull"),
                "last_match_time": item.get("last_match_time"),
                "similarity": float(item["similarity"])
                if isinstance(item.get("similarity"), (int, float))
                else None,
            }
        )
        if len(results) >= limit:
            break

    return results


def fetch_player_profile(acc_id):
    url = f"https://api.opendota.com/api/players/{acc_id}"
    response = requests.get(url, timeout=15)
    response.raise_for_status()
    data = response.json()

    profile = data.get("profile") or {}
    mmr_estimate = data.get("mmr_estimate") or {}
    raw_mmr = data.get("computed_mmr")
    if raw_mmr is None:
        raw_mmr = mmr_estimate.get("estimate")

    estimated_mmr = None
    if isinstance(raw_mmr, (int, float)):
        estimated_mmr = int(round(raw_mmr))

    return {
        "persona_name": profile.get("personaname"),
        "avatar_url": profile.get("avatarfull") or profile.get("avatarmedium"),
        "profile_url": profile.get("profileurl"),
        "rank_tier": data.get("rank_tier"),
        "leaderboard_rank": data.get("leaderboard_rank"),
        "estimated_mmr": estimated_mmr,
    }


def fetch_match_history(acc_id, limit=20, days=None, offset=0):
    url = f"https://api.opendota.com/api/players/{acc_id}/matches"

    params = {"offset": offset}

    if limit is not None:
        params["limit"] = limit

    if days is not None:
        params["date"] = days

    response = requests.get(url, params=params, timeout=15)
    response.raise_for_status()

    return response.json()


def fetch_all_matches(acc_id, days=7):
    all_matches = []
    offset = 0
    batch_size = 100

    while True:
        batch = fetch_match_history(
            acc_id,
            limit=batch_size,
            days=days,
            offset=offset,
        )

        all_matches.extend(batch)

        if len(batch) < batch_size:
            break

        offset += batch_size

    return all_matches
