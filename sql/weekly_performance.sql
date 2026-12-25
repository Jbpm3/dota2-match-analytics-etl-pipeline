
WITH weekly_stats AS (
    SELECT
        DATE_TRUNC('week', TO_TIMESTAMP(start_time) AT TIME ZONE 'UTC')::DATE AS week_start,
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
    GROUP BY week_start
)

SELECT
    week_start,
    matches_played,
    wins,
    matches_played - wins AS losses,
    ROUND(
        (wins::NUMERIC / NULLIF(matches_played, 0)) * 100,
        2
    ) AS win_rate
FROM weekly_stats
ORDER BY week_start DESC;
