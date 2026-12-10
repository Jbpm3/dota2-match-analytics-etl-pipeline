CREATE TABLE IF NOT EXISTS player_matches (
    account_id BIGINT NOT NULL,
    match_id BIGINT NOT NULL,
    hero_id INTEGER NOT NULL,
    player_slot INTEGER NOT NULL,
    radiant_win BOOLEAN NOT NULL,
    start_time BIGINT NOT NULL,
    duration INTEGER,
    PRIMARY KEY (account_id, match_id)
);