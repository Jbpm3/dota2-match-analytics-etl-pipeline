import requests

def fetch_match_history(acc_id, limit=20):
    url = f"https://api.opendota.com/api/players/{acc_id}/matches"

    params = {"limit": limit}

    response = requests.get(url, params=params, timeout=15)
    response.raise_for_status()

    return response.json()