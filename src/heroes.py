from datetime import datetime, timedelta, timezone
import requests
from database import get_connection

STEAM_CDN_BASE = "https://cdn.cloudflare.steamstatic.com"


def fetch_hero_names():
    url = "https://api.opendota.com/api/heroes"
    response = requests.get(url, timeout=15)
    response.raise_for_status()

    return {
        int(hero["id"]): hero["localized_name"]
        for hero in response.json()
    }


def fetch_hero_catalog():
    url = "https://api.opendota.com/api/constants/heroes"
    response = requests.get(url, timeout=15)
    response.raise_for_status()

    catalog = []
    for hero in response.json().values():
        image_path = hero.get("img")
        image_url = f"{STEAM_CDN_BASE}{image_path}" if image_path else None
        catalog.append(
            (
                int(hero["id"]),
                hero.get("localized_name") or "Unknown Hero",
                hero.get("primary_attr"),
                image_url,
            )
        )

    return catalog


def fetch_hero_image(hero_id):
    for catalog_hero_id, _name, _attr, image_url in fetch_hero_catalog():
        if catalog_hero_id == int(hero_id):
            return image_url
    return None


def sync_heroes_if_stale(max_age_hours=24):
    cutoff = datetime.now(timezone.utc) - timedelta(hours=max_age_hours)

    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT COUNT(*), MAX(updated_at) FROM heroes")
            row = cur.fetchone()
            count = row[0] if row else 0
            last_updated = row[1] if row else None

            if count > 0 and last_updated is not None and last_updated >= cutoff:
                return count

            rows = fetch_hero_catalog()
            if not rows:
                return count

            cur.executemany(
                """
                INSERT INTO heroes (
                    hero_id,
                    localized_name,
                    primary_attr,
                    image_url,
                    updated_at
                )
                VALUES (%s, %s, %s, %s, NOW())
                ON CONFLICT (hero_id) DO UPDATE SET
                    localized_name = EXCLUDED.localized_name,
                    primary_attr = EXCLUDED.primary_attr,
                    image_url = EXCLUDED.image_url,
                    updated_at = NOW()
                """,
                rows,
            )
            return len(rows)
