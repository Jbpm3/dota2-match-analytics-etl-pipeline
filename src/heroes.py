from datetime import datetime, timedelta, timezone
import threading
import requests
from api import _get_json
from database import get_connection

STEAM_CDN_BASE = "https://cdn.cloudflare.steamstatic.com"
_heroes_lock = threading.Lock()
_heroes_fetched_at: datetime | None = None


def _is_cache_fresh(now: datetime, max_age_hours: float) -> bool:
    return (
        _heroes_fetched_at is not None
        and now < _heroes_fetched_at + timedelta(hours=max_age_hours)
    )


def fetch_hero_names():
    url = "https://api.opendota.com/api/heroes"
    data = _get_json(url, timeout=15)
    if not isinstance(data, list):
        raise requests.RequestException(
            "OpenDota heroes response had an unexpected format."
        )

    return {
        int(hero["id"]): hero["localized_name"]
        for hero in data
    }


def fetch_hero_catalog():
    url = "https://api.opendota.com/api/constants/heroes"
    data = _get_json(url, timeout=15)
    if not isinstance(data, dict):
        raise requests.RequestException(
            "OpenDota hero constants response had an unexpected format."
        )

    catalog = []
    for hero in data.values():
        if not isinstance(hero, dict) or "id" not in hero:
            continue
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
    global _heroes_fetched_at
    now = datetime.now(timezone.utc)
    if _is_cache_fresh(now, max_age_hours):
        return 0

    with _heroes_lock:
        now = datetime.now(timezone.utc)
        if _is_cache_fresh(now, max_age_hours):
            return 0

        cutoff = now - timedelta(hours=max_age_hours)

        with get_connection() as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT COUNT(*), MAX(updated_at) FROM heroes")
                row = cur.fetchone()
                count = row[0] if row else 0
                last_updated = row[1] if row else None

                if count > 0 and last_updated is not None and last_updated >= cutoff:
                    _heroes_fetched_at = last_updated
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
                _heroes_fetched_at = datetime.now(timezone.utc)
                return len(rows)
