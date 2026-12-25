import time
import requests

RETRYABLE_STATUS_CODES = {429, 502, 503, 504}
DEFAULT_MAX_PAGES = 50
MAX_RETRY_AFTER_SECONDS = 2.0


def _get_json(url, params=None, timeout=15, session=None, retries=2):
    client = session if session is not None else requests
    last_response = None

    for attempt in range(retries + 1):
        response = client.get(url, params=params, timeout=timeout)
        last_response = response
        if response.status_code in RETRYABLE_STATUS_CODES and attempt < retries:
            retry_after = response.headers.get("Retry-After")
            delay = 0.5 * (2 ** attempt)
            if retry_after:
                try:
                    delay = min(float(retry_after), MAX_RETRY_AFTER_SECONDS)
                except ValueError:
                    pass
            time.sleep(max(0.0, delay))
            continue

        response.raise_for_status()
        try:
            return response.json()
        except ValueError as exc:
            raise requests.RequestException(
                "OpenDota API returned invalid JSON."
            ) from exc

    last_response.raise_for_status()
    return None


def search_players(query, limit=8):
    url = "https://api.opendota.com/api/search"
    data = _get_json(url, params={"q": query}, timeout=10)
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
    data = _get_json(url, timeout=15)
    if not isinstance(data, dict):
        raise requests.RequestException(
            "OpenDota player profile response had an unexpected format."
        )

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


def fetch_match_history(acc_id, limit=20, days=None, offset=0, session=None):
    url = f"https://api.opendota.com/api/players/{acc_id}/matches"

    params = {"offset": offset}

    if limit is not None:
        params["limit"] = limit

    if days is not None:
        params["date"] = days

    data = _get_json(url, params=params, timeout=15, session=session)
    if not isinstance(data, list):
        raise requests.RequestException(
            "OpenDota match history response had an unexpected format."
        )

    return data


def fetch_all_matches(acc_id, days=7, max_pages=DEFAULT_MAX_PAGES):
    all_matches = []
    seen_match_ids = set()
    offset = 0
    batch_size = 100

    with requests.Session() as session:
        for _ in range(max_pages):
            batch = fetch_match_history(
                acc_id,
                limit=batch_size,
                days=days,
                offset=offset,
                session=session,
            )

            if not batch:
                break

            for match in batch:
                if not isinstance(match, dict):
                    continue
                match_id = match.get("match_id")
                if match_id in seen_match_ids:
                    continue
                if match_id is not None:
                    seen_match_ids.add(match_id)
                all_matches.append(match)

            if len(batch) < batch_size:
                break

            offset += batch_size

    return all_matches
