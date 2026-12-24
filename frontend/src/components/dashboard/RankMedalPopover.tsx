import { useEffect, useRef, useState } from 'react'
import { RANK_BRACKETS, decodeRankTier } from '../../data/rankBrackets'
import type { PlayerProfile } from '../../types/player'

type RankMedalPopoverProps = {
  profile: PlayerProfile | null
}

function RankMedalPopover({ profile }: RankMedalPopoverProps) {
  const [pinned, setPinned] = useState(false)
  const [failedIconUrl, setFailedIconUrl] = useState<string | null>(null)
  const [failedStarUrl, setFailedStarUrl] = useState<string | null>(null)
  const wrapRef = useRef<HTMLDivElement | null>(null)

  const rank = decodeRankTier(
    profile?.rank_tier ?? null,
    profile?.leaderboard_rank ?? null,
  )

  useEffect(() => {
    if (!pinned) return

    function handleOutsideClick(event: MouseEvent) {
      if (
        wrapRef.current &&
        event.target instanceof Node &&
        !wrapRef.current.contains(event.target)
      ) {
        setPinned(false)
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setPinned(false)
      }
    }

    document.addEventListener('mousedown', handleOutsideClick)
    document.addEventListener('keydown', handleEscape)
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [pinned])

  const showMedalImage = failedIconUrl !== rank.medalIconUrl
  const showStarImage =
    rank.starIconUrl !== null && failedStarUrl !== rank.starIconUrl

  return (
    <div
      ref={wrapRef}
      className={`rank-medal-wrap${pinned ? ' pinned' : ''}`}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          setPinned(false)
          if (document.activeElement instanceof HTMLElement) {
            document.activeElement.blur()
          }
        }
      }}
    >
      <button
        type="button"
        className="rank-medal-trigger"
        aria-expanded={pinned}
        aria-haspopup="dialog"
        aria-label={`${rank.label}, inspect rank MMR ranges`}
        onClick={() => setPinned((prev) => !prev)}
      >
        <div className="rank-medal-visual">
          {showMedalImage ? (
            <>
              {showStarImage && rank.starIconUrl && (
                <img
                  src={rank.starIconUrl}
                  alt=""
                  width={48}
                  height={48}
                  aria-hidden="true"
                  className="rank-star-img"
                  onError={() => setFailedStarUrl(rank.starIconUrl)}
                />
              )}
              <img
                src={rank.medalIconUrl}
                alt={`${rank.label} medal`}
                width={48}
                height={48}
                className="rank-icon-img"
                onError={() => setFailedIconUrl(rank.medalIconUrl)}
              />
            </>
          ) : (
            <div className="rank-crest-fallback" style={{ color: rank.color }}>
              <span className="rank-crest-roman">{rank.roman}</span>
              {rank.tier > 0 && rank.tier < 8 && (
                <span className="rank-crest-stars" aria-hidden="true">
                  {'★'.repeat(rank.star)}
                </span>
              )}
            </div>
          )}
        </div>

        <div className="rank-medal-copy">
          <div className="rank-medal-top">
            <span className="rank-medal-label" style={{ color: rank.color }}>
              {rank.label}
            </span>
            <span className="rank-chevron" aria-hidden="true">
              <svg
                width="11"
                height="11"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M4 6l4 4 4-4" />
              </svg>
            </span>
          </div>
          <div className="rank-bracket-line mono-num">{rank.range}</div>
        </div>
      </button>

      <div
        className="rank-popover"
        role="dialog"
        aria-label="Dota 2 rank medals and MMR ranges"
      >
        <div className="rank-popover-header">
          <div>
            <h3>Dota 2 rank medals and MMR ranges</h3>
            <p>
              Current:{' '}
              <strong style={{ color: 'var(--color-ember)' }}>
                {rank.label} ({rank.range})
              </strong>
            </p>
          </div>
          <span className="rank-pin-hint">
            {pinned ? 'Pinned (click outside to close)' : 'Click medal to pin'}
          </span>
        </div>

        <div className="rank-table-scroll">
          <table className="rank-table">
            <thead>
              <tr>
                <th>Medal</th>
                <th>Star I</th>
                <th>Star II</th>
                <th>Star III</th>
                <th>Star IV</th>
                <th>Star V</th>
              </tr>
            </thead>
            <tbody>
              {RANK_BRACKETS.map((row) => {
                const isCurrentTier = row.tier === rank.tier

                if (row.tier === 8) {
                  return (
                    <tr
                      key={row.tier}
                      className={isCurrentTier ? 'rank-row-current' : undefined}
                    >
                      <td
                        className="rank-medal-cell"
                        style={{ color: row.color }}
                      >
                        {row.name}
                      </td>
                      <td
                        colSpan={5}
                        className={`rank-immortal-cell mono-num${isCurrentTier ? ' current' : ''}`}
                      >
                        {row.immortalRange}
                        {isCurrentTier &&
                        profile?.leaderboard_rank !== null &&
                        profile?.leaderboard_rank !== undefined
                          ? ` (You: #${profile.leaderboard_rank})`
                          : ''}
                      </td>
                    </tr>
                  )
                }

                return (
                  <tr key={row.tier}>
                    <td
                      className="rank-medal-cell"
                      style={{ color: row.color }}
                    >
                      {row.name}
                    </td>
                    {row.stars?.map((rangeText, index) => {
                      const isCurrentCell =
                        isCurrentTier && index + 1 === rank.star
                      return (
                        <td
                          key={rangeText}
                          className={`rank-star-cell mono-num${isCurrentCell ? ' current' : ''}`}
                        >
                          {rangeText}
                        </td>
                      )
                    })}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        <p className="rank-popover-note">
          Valve does not expose exact private MMR in public APIs. This medal
          comes from Valve&apos;s official <code>rank_tier</code>; star brackets
          follow standard Glicko thresholds (~154 MMR/star Herald–Ancient,
          ~200/star Divine, 5,620+ Immortal).
        </p>
      </div>
    </div>
  )
}

export default RankMedalPopover
