CREATE TABLE IF NOT EXISTS player_matches (
    account_id BIGINT NOT NULL,
    match_id BIGINT NOT NULL,
    hero_id INTEGER NOT NULL,
    player_slot INTEGER NOT NULL,
    radiant_win BOOLEAN NOT NULL,
    start_time BIGINT NOT NULL,
    duration INTEGER,
    lobby_type INTEGER,
    game_mode INTEGER,
    kills INTEGER,
    deaths INTEGER,
    assists INTEGER,
    party_size INTEGER,
    PRIMARY KEY (account_id, match_id)
);

ALTER TABLE player_matches ADD COLUMN IF NOT EXISTS lobby_type INTEGER;
ALTER TABLE player_matches ADD COLUMN IF NOT EXISTS game_mode INTEGER;
ALTER TABLE player_matches ADD COLUMN IF NOT EXISTS kills INTEGER;
ALTER TABLE player_matches ADD COLUMN IF NOT EXISTS deaths INTEGER;
ALTER TABLE player_matches ADD COLUMN IF NOT EXISTS assists INTEGER;
ALTER TABLE player_matches ADD COLUMN IF NOT EXISTS party_size INTEGER;

CREATE INDEX IF NOT EXISTS idx_player_matches_account_time
    ON player_matches (account_id, start_time DESC);

CREATE TABLE IF NOT EXISTS heroes (
    hero_id INTEGER PRIMARY KEY,
    localized_name TEXT NOT NULL,
    primary_attr TEXT,
    image_url TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS player_syncs (
    account_id BIGINT PRIMARY KEY,
    last_synced_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    matches_synced INTEGER NOT NULL DEFAULT 0,
    window_days INTEGER NOT NULL DEFAULT 90
);

CREATE TABLE IF NOT EXISTS player_profiles (
    account_id BIGINT PRIMARY KEY,
    persona_name TEXT,
    avatar_url TEXT,
    profile_url TEXT,
    rank_tier INTEGER,
    leaderboard_rank INTEGER,
    estimated_mmr INTEGER,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
