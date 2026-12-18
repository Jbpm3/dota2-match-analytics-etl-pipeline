SELECT
    hero_id,
    COUNT(*) AS matches_played,
    SUM(
        CASE
            WHEN (player_slot < 128 AND radiant_win = TRUE)
              OR (player_slot >= 128 AND radiant_win = FALSE)
            THEN 1
            ELSE 0
        END
    ) AS wins
FROM player_matches
WHERE account_id = 909467283
GROUP BY hero_id
ORDER BY matches_played DESC;