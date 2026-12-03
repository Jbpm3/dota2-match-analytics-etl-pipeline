import requests


def fetch_match_history(acc_id, limit=20, days=None):
    url = f"https://api.opendota.com/api/players/{acc_id}/matches"

    params = {}

    if limit is not None:
        params["limit"] = limit

    if days is not None:
        params["date"] = days

    response = requests.get(url, params=params, timeout=15)
    response.raise_for_status()

    return response.json()
