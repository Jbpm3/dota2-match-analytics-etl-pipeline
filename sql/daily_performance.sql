
SELECT
    DATE(TO_TIMESTAMP(start_time) AT TIME ZONE 'UTC') AS match_date,
    COUNT(*) AS matches_played,

    SUM(
        CASE
            WHEN (player_slot < 128 AND radiant_win = TRUE)
              OR (player_slot >= 128 AND radiant_win = FALSE)
            THEN 1
            ELSE 0
        END
    ) AS wins,

    COUNT(*) - SUM(
        CASE
            WHEN (player_slot < 128 AND radiant_win = TRUE)
              OR (player_slot >= 128 AND radiant_win = FALSE)
            THEN 1
            ELSE 0
        END
    ) AS losses,

    ROUND(
        (
            SUM(
                CASE
                    WHEN (player_slot < 128 AND radiant_win = TRUE)
                      OR (player_slot >= 128 AND radiant_win = FALSE)
                    THEN 1
                    ELSE 0
                END
            )::NUMERIC / NULLIF(COUNT(*), 0)
        ) * 100,
        2
    ) AS win_rate

FROM player_matches
WHERE account_id = 909467283
GROUP BY match_date
ORDER BY match_date DESC;
