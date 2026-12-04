import requests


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
            offset=offset
        )

        print(f"Offset: {offset}, Retrieved: {len(batch)}")
        
        all_matches.extend(batch)

        if len(batch) < batch_size: 
            break
    
        offset += batch_size
    
    return all_matches