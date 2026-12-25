import { useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import PrivateProfileNotice from '../components/dashboard/PrivateProfileNotice'
import type {
  ActivityCalendarDay,
  HeroWindowFilter,
  InsightsBreakdownResponse,
  InsightsTzMode,
  PlayerSummary,
  PoolHighlightHero,
  QueueMode,
} from '../types/player'
import {
  formatWindowLabel,
  getAttributeMeta,
  getHeroAbbr,
  getWindowSelectValue,
  parseCustomDaysInput,
  PRESET_INSIGHTS_WINDOWS,
} from '../utils/heroMeta'

const QUEUE_MODES: readonly { value: QueueMode; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'ranked', label: 'Ranked' },
  { value: 'unranked', label: 'Unranked' },
  { value: 'turbo', label: 'Turbo' },
]

type InsightsProps = {
  player: PlayerSummary
  breakdown: InsightsBreakdownResponse | null
  mode: QueueMode
  windowFilter: HeroWindowFilter
  tzMode: InsightsTzMode
  localTz: string
  loading: boolean
  error: string | null
  syncing: boolean
  onModeChange: (mode: QueueMode) => void
  onWindowChange: (windowFilter: HeroWindowFilter) => void
  onTzModeChange: (tzMode: InsightsTzMode) => void
  onInspectHeroMatches: (heroId: number) => void
  onRetry: () => void
  onSync: () => void
}

function TrendArrow({ up }: { up: boolean }) {
  return (
    <svg
      width="9"
      height="9"
      viewBox="0 0 12 12"
      fill="currentColor"
      className="trend-icon"
      aria-hidden="true"
    >
      <path
        d={
          up
            ? 'M6 2.5L10.5 9.5H1.5L6 2.5Z'
            : 'M6 9.5L1.5 2.5H10.5L6 9.5Z'
        }
      />
    </svg>
  )
}

function getInitials(name: string): string {
  const cleaned = name.trim()
  if (!cleaned) return 'D2'
  const words = cleaned.split(/\s+/)
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase()
  }
  return cleaned.slice(0, 2).toUpperCase()
}

function formatDuration(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) {
    return '—'
  }
  const mins = Math.floor(seconds / 60)
  const secs = Math.floor(seconds % 60)
  return `${mins}:${String(secs).padStart(2, '0')}`
}

function formatCalendarDate(isoDate: string): string {
  const parsed = new Date(`${isoDate}T00:00:00Z`)
  if (Number.isNaN(parsed.getTime())) return isoDate
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(parsed)
}

function formatDayReadout(day: ActivityCalendarDay): string {
  const dateLabel = formatCalendarDate(day.date)
  if (day.matches_played === 0 || day.win_rate === null) {
    return `${dateLabel}: 0 matches`
  }
  return `${dateLabel}: ${day.matches_played} ${day.matches_played === 1 ? 'match' : 'matches'} (${day.wins}W–${day.losses}L, ${day.win_rate.toFixed(1)}%)`
}

function WinRateCell({
  matchesPlayed,
  winRate,
}: {
  matchesPlayed: number
  winRate: number | null
}) {
  if (matchesPlayed === 0 || winRate === null) {
    return <span className="muted-val">—</span>
  }
  const isWin = winRate >= 50
  return (
    <span className={isWin ? 'tone-win' : 'tone-loss'}>
      <TrendArrow up={isWin} />
      {winRate.toFixed(1)}%
    </span>
  )
}

function HighlightHeroTable({
  heroes,
  kind,
  failedHeroImgs,
  onImageError,
  onInspectHeroMatches,
}: {
  heroes: PoolHighlightHero[]
  kind: 'climbers' | 'traps'
  failedHeroImgs: Record<number, boolean>
  onImageError: (heroId: number) => void
  onInspectHeroMatches: (heroId: number) => void
}) {
  if (heroes.length === 0) {
    return (
      <div className="empty-panel-state">
        <p>
          {kind === 'climbers'
            ? 'No qualifying climbers in this window.'
            : 'No pool traps flagged in this window.'}
        </p>
      </div>
    )
  }

  return (
    <div className="table-scroll">
      <table className="heroes-table insights-hero-table">
        <thead>
          <tr>
            <th>Hero</th>
            <th className="col-record">Record</th>
            <th className="col-record">Win %</th>
          </tr>
        </thead>
        <tbody>
          {heroes.map((hero) => {
            const attr = getAttributeMeta(hero.primary_attr)
            const isWin = hero.win_rate >= 50
            const showImage =
              hero.hero_image !== null && !failedHeroImgs[hero.hero_id]
            const netSign = hero.net_wins > 0 ? '+' : ''
            const netTone =
              hero.net_wins > 0
                ? 'tone-win'
                : hero.net_wins < 0
                  ? 'tone-loss'
                  : 'muted-val'

            return (
              <tr key={hero.hero_id} className="hero-table-row">
                <td className="hero-cell-name">
                  <div className="hero-identity">
                    <button
                      type="button"
                      className="hero-drilldown-btn"
                      aria-label={`View matches on ${hero.hero_name}`}
                      onClick={() => onInspectHeroMatches(hero.hero_id)}
                    >
                      <span className="hero-row-portrait">
                        <span
                          className="hero-attr-strip"
                          style={{ backgroundColor: attr.color }}
                          aria-hidden="true"
                        />
                        {showImage && hero.hero_image ? (
                          <img
                            src={hero.hero_image}
                            alt=""
                            width={46}
                            height={26}
                            loading="lazy"
                            onError={() => onImageError(hero.hero_id)}
                          />
                        ) : (
                          <span
                            className="hero-row-abbr mono-num"
                            style={{ color: attr.color }}
                          >
                            {getHeroAbbr(hero.hero_name)}
                          </span>
                        )}
                      </span>
                      <span className="hero-row-name">{hero.hero_name}</span>
                    </button>

                    <span className="hero-row-sub">
                      <span
                        className="mono-num"
                        style={{ color: attr.color }}
                        title={`${attr.label} hero`}
                      >
                        {attr.code}
                      </span>
                      {kind === 'traps' && (
                        <span className="trap-hero-note">Trap</span>
                      )}
                    </span>
                  </div>
                </td>

                <td className="hero-cell-record mono-num">
                  <span>
                    <span className="tone-win">{hero.wins}</span>
                    <span className="record-sep">–</span>
                    <span className="tone-loss">{hero.losses}</span>
                  </span>
                  <span className={`net-inline ${netTone}`}>
                    {netSign}
                    {hero.net_wins}
                  </span>
                </td>

                <td className="hero-cell-record mono-num">
                  <span className={isWin ? 'tone-win' : 'tone-loss'}>
                    <TrendArrow up={isWin} />
                    {hero.win_rate.toFixed(1)}%
                  </span>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function Insights({
  player,
  breakdown,
  mode,
  windowFilter,
  tzMode,
  localTz,
  loading,
  error,
  syncing,
  onModeChange,
  onWindowChange,
  onTzModeChange,
  onInspectHeroMatches,
  onRetry,
  onSync,
}: InsightsProps) {
  const [customOpen, setCustomOpen] = useState(false)
  const [customDaysInput, setCustomDaysInput] = useState('')
  const [customErrorState, setCustomErrorState] = useState<{
    accountId: number
    message: string
  } | null>(null)
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null)
  const [failedHeroImgs, setFailedHeroImgs] = useState<Record<number, boolean>>(
    {},
  )
  const [activeDayDate, setActiveDayDate] = useState<string | null>(null)
  const calendarGridRef = useRef<HTMLDivElement | null>(null)
  const dayButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({})

  const customError =
    customErrorState?.accountId === player.account_id
      ? customErrorState.message
      : null

  function setCustomError(message: string | null) {
    setCustomErrorState(
      message ? { accountId: player.account_id, message } : null,
    )
  }

  const displayName =
    player.profile?.persona_name?.trim() || `Account #${player.account_id}`
  const avatarUrl = player.profile?.avatar_url ?? null
  const showAvatar = avatarUrl !== null && failedAvatarUrl !== avatarUrl

  const selectValue = getWindowSelectValue(
    windowFilter,
    customOpen,
    PRESET_INSIGHTS_WINDOWS,
  )
  const isCustomActive = selectValue === 'custom'

  function handleWindowSelect(value: string) {
    setCustomError(null)
    if (value === 'custom') {
      setCustomOpen(true)
      setCustomDaysInput(
        windowFilter.kind === 'days' ? String(windowFilter.days) : '45',
      )
      return
    }
    setCustomOpen(false)
    if (value === 'all') {
      onWindowChange({ kind: 'all' })
      return
    }
    const parsedDays = Number(value)
    if (Number.isInteger(parsedDays) && parsedDays >= 1 && parsedDays <= 365) {
      onWindowChange({ kind: 'days', days: parsedDays })
    }
  }

  function handleCustomSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const parsed = parseCustomDaysInput(customDaysInput)
    if ('error' in parsed) {
      setCustomError(parsed.error)
      return
    }
    setCustomError(null)
    setCustomOpen(false)
    onWindowChange({ kind: 'days', days: parsed.days })
  }

  const calendar = breakdown?.activity_calendar ?? []
  const defaultCalendarDay =
    [...calendar].reverse().find((day) => day.matches_played > 0) ??
    calendar[calendar.length - 1] ??
    null
  const focusedDay =
    (activeDayDate
      ? calendar.find((day) => day.date === activeDayDate)
      : null) ?? defaultCalendarDay

  function getCalendarColumnCount(): number {
    const gridEl = calendarGridRef.current
    if (gridEl) {
      const tracks = window
        .getComputedStyle(gridEl)
        .gridTemplateColumns.trim()
        .split(/\s+/)
        .filter(Boolean).length
      if (tracks > 0) return tracks
    }
    return window.matchMedia('(max-width: 640px)').matches ? 7 : 18
  }

  function handleCalendarKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) {
    if (calendar.length === 0) return
    const cols = getCalendarColumnCount()
    let targetIndex: number | null = null

    if (event.key === 'ArrowRight') {
      targetIndex = index + 1
    } else if (event.key === 'ArrowLeft') {
      targetIndex = index - 1
    } else if (event.key === 'ArrowDown') {
      targetIndex = index + cols
    } else if (event.key === 'ArrowUp') {
      targetIndex = index - cols
    } else if (event.key === 'Home') {
      targetIndex = 0
    } else if (event.key === 'End') {
      targetIndex = calendar.length - 1
    }

    if (targetIndex === null) return
    event.preventDefault()

    const clamped = Math.max(0, Math.min(calendar.length - 1, targetIndex))
    const targetDay = calendar[clamped]
    if (!targetDay) return
    setActiveDayDate(targetDay.date)
    dayButtonRefs.current[targetDay.date]?.focus()
  }

  const maxTimeMatches = (breakdown?.time_of_day ?? []).reduce(
    (maxVal, row) => Math.max(maxVal, row.matches_played),
    0,
  )
  const maxPaceMatches = (breakdown?.game_pace ?? []).reduce(
    (maxVal, row) => Math.max(maxVal, row.matches_played),
    0,
  )
  const maxStreakMatches = (breakdown?.streak_outcomes ?? []).reduce(
    (maxVal, row) => Math.max(maxVal, row.matches_played),
    0,
  )

  const lobbyRows = breakdown
    ? [
        ...breakdown.lobby_splits.side.map((item) => ({
          id: `side-${item.key}`,
          label: item.label,
          matches_played: item.matches_played,
          wins: item.wins,
          losses: item.losses,
          win_rate: item.win_rate,
        })),
        {
          id: 'party-solo',
          label: 'Solo',
          matches_played: breakdown.lobby_splits.party.solo.matches_played,
          wins: breakdown.lobby_splits.party.solo.wins,
          losses: breakdown.lobby_splits.party.solo.losses,
          win_rate: breakdown.lobby_splits.party.solo.win_rate,
        },
        {
          id: 'party-group',
          label: 'Party',
          matches_played: breakdown.lobby_splits.party.party.matches_played,
          wins: breakdown.lobby_splits.party.party.wins,
          losses: breakdown.lobby_splits.party.party.losses,
          win_rate: breakdown.lobby_splits.party.party.win_rate,
        },
        ...breakdown.lobby_splits.modes.map((item) => ({
          id: `mode-${item.key}`,
          label: item.label,
          matches_played: item.matches_played,
          wins: item.wins,
          losses: item.losses,
          win_rate: item.win_rate,
        })),
      ]
    : []

  const maxLobbyMatches = lobbyRows.reduce(
    (maxVal, row) => Math.max(maxVal, row.matches_played),
    0,
  )

  const summary = breakdown?.summary
  const summaryIsWin = (summary?.win_rate ?? 0) >= 50

  return (
    <div className="overview-stack">
      <section className="heroes-pool-header" aria-label="Insights context">
        <div className="heroes-pool-identity">
          <div className="mini-avatar">
            {showAvatar ? (
              <img
                src={avatarUrl}
                alt={`${displayName} Steam avatar`}
                width={36}
                height={36}
                onError={() => setFailedAvatarUrl(avatarUrl)}
              />
            ) : (
              <span>{getInitials(displayName)}</span>
            )}
          </div>

          <div className="heroes-pool-copy">
            <div className="heroes-pool-title-row">
              <h1>Insights</h1>
              <span className="heroes-pool-player">
                {displayName}{' '}
                <span className="mono-num">#{player.account_id}</span>
              </span>
            </div>

            <div className="heroes-pool-summary mono-num">
              {summary ? (
                <>
                  <span>
                    <strong>{summary.total_matches}</strong>{' '}
                    {summary.total_matches === 1 ? 'match' : 'matches'} (
                    {formatWindowLabel(windowFilter).toLowerCase()})
                  </span>
                  {summary.total_matches > 0 && (
                    <span>
                      Win rate:{' '}
                      <strong className={summaryIsWin ? 'tone-win' : 'tone-loss'}>
                        {summary.win_rate.toFixed(1)}%
                      </strong>{' '}
                      ({summary.wins}W–{summary.losses}L)
                    </span>
                  )}
                </>
              ) : (
                <span>{formatWindowLabel(windowFilter)}</span>
              )}
            </div>
          </div>
        </div>

        <div
          className="mode-tabs"
          role="group"
          aria-label="Direct game mode filter"
        >
          {QUEUE_MODES.map((item) => {
            const isActive = mode === item.value
            return (
              <button
                key={item.value}
                type="button"
                className={`mode-tab${isActive ? ' active' : ''}`}
                aria-pressed={isActive}
                onClick={() => onModeChange(item.value)}
              >
                {item.label}
              </button>
            )
          })}
        </div>
      </section>

      {player.stored_matches === 0 && (
        <PrivateProfileNotice syncing={syncing} onSync={onSync} />
      )}

      <section className="heroes-filter-bar" aria-label="Insights filters">
        <div className="heroes-filter-controls">
          <label className="sr-only" htmlFor="insights-window-filter">
            Insights time window
          </label>
          <select
            id="insights-window-filter"
            className="roshan-select"
            value={selectValue}
            onChange={(event) => handleWindowSelect(event.target.value)}
          >
            <option value="7">Last 7 days</option>
            <option value="30">Last 30 days</option>
            <option value="90">Last 90 days</option>
            <option value="180">Last 180 days</option>
            <option value="365">Last 365 days</option>
            <option value="all">All stored</option>
            <option value="custom">
              {windowFilter.kind === 'days' &&
              !PRESET_INSIGHTS_WINDOWS.some((d) => d === windowFilter.days)
                ? `Custom (${windowFilter.days}d)`
                : 'Custom days…'}
            </option>
          </select>

          <label className="sr-only" htmlFor="insights-tz-filter">
            Time-of-day timezone
          </label>
          <select
            id="insights-tz-filter"
            className="roshan-select"
            value={tzMode}
            onChange={(event) => {
              const next = event.target.value
              if (next === 'local' || next === 'utc') {
                onTzModeChange(next)
              }
            }}
          >
            <option value="local">Local TZ ({localTz})</option>
            <option value="utc">UTC</option>
          </select>
        </div>

        {isCustomActive && (
          <form className="hero-custom-days-form" onSubmit={handleCustomSubmit}>
            <label htmlFor="insights-custom-days">Custom days (1–365):</label>
            <input
              id="insights-custom-days"
              type="text"
              inputMode="numeric"
              value={customDaysInput}
              onChange={(event) => setCustomDaysInput(event.target.value)}
              placeholder="e.g. 45"
            />
            <button type="submit">Apply</button>
          </form>
        )}

        {customError && (
          <p className="custom-range-error" role="alert">
            {customError}
          </p>
        )}
      </section>

      {loading ? (
        <div className="overview-stack" aria-live="polite">
          <div className="heroes-loading-skeleton" aria-hidden="true">
            <span className="skeleton-line" style={{ width: 140, height: 16 }} />
            <span className="skeleton-line" style={{ width: '100%', height: 76 }} />
          </div>
          <div className="insights-two-col" aria-hidden="true">
            <div className="heroes-loading-skeleton">
              {[1, 2, 3, 4].map((row) => (
                <span
                  key={row}
                  className="skeleton-line"
                  style={{ width: '100%', height: 32 }}
                />
              ))}
            </div>
            <div className="heroes-loading-skeleton">
              {[1, 2, 3].map((row) => (
                <span
                  key={row}
                  className="skeleton-line"
                  style={{ width: '100%', height: 32 }}
                />
              ))}
            </div>
          </div>
          <div className="insights-two-col" aria-hidden="true">
            <div className="heroes-loading-skeleton">
              {[1, 2, 3, 4, 5].map((row) => (
                <span
                  key={row}
                  className="skeleton-line"
                  style={{ width: '100%', height: 30 }}
                />
              ))}
            </div>
            <div className="heroes-loading-skeleton">
              {[1, 2, 3, 4].map((row) => (
                <span
                  key={row}
                  className="skeleton-line"
                  style={{ width: '100%', height: 30 }}
                />
              ))}
            </div>
          </div>
          <div className="insights-two-col" aria-hidden="true">
            <div className="heroes-loading-skeleton">
              {[1, 2, 3].map((row) => (
                <span
                  key={row}
                  className="skeleton-line"
                  style={{ width: '100%', height: 34 }}
                />
              ))}
            </div>
            <div className="heroes-loading-skeleton">
              {[1, 2, 3].map((row) => (
                <span
                  key={row}
                  className="skeleton-line"
                  style={{ width: '100%', height: 34 }}
                />
              ))}
            </div>
          </div>
        </div>
      ) : error ? (
        <div className="chart-error-box" role="alert">
          <div>
            <strong>Could not load insights breakdown</strong>
            <p>{error}</p>
          </div>
          <button type="button" className="retry-btn" onClick={onRetry}>
            Retry
          </button>
        </div>
      ) : breakdown ? (
        <>
          <section className="section-block" aria-label="Activity calendar">
            <div className="section-bar">
              <div className="section-bar-left">
                <h2>Activity calendar</h2>
                <span className="section-scope mono-num">
                  {calendar.length} days ({breakdown.tz})
                </span>
              </div>
              {focusedDay && (
                <p className="chart-readout mono-num" aria-live="polite">
                  {formatDayReadout(focusedDay)}
                </p>
              )}
            </div>

            <div className="surface-flat calendar-surface">
              {calendar.length === 0 ? (
                <div className="empty-panel-state">
                  <p>No calendar activity recorded.</p>
                </div>
              ) : (
                <>
                  <div className="calendar-grid" ref={calendarGridRef}>
                    {calendar.map((day, index) => {
                      const isZero =
                        day.matches_played === 0 || day.win_rate === null
                      const isWin = !isZero && (day.win_rate ?? 0) >= 50
                      const volumeClass =
                        day.matches_played >= 3 ? ' vol-high' : ' vol-low'
                      const stateClass = isZero
                        ? ' empty'
                        : isWin
                          ? ` win${volumeClass}`
                          : ' loss'
                      const isSelected = focusedDay?.date === day.date

                      return (
                        <button
                          key={day.date}
                          ref={(node) => {
                            if (node) {
                              dayButtonRefs.current[day.date] = node
                            } else {
                              delete dayButtonRefs.current[day.date]
                            }
                          }}
                          type="button"
                          tabIndex={isSelected ? 0 : -1}
                          className={`calendar-day-btn${stateClass}${isSelected ? ' selected' : ''}`}
                          aria-label={formatDayReadout(day)}
                          aria-pressed={isSelected}
                          onMouseEnter={() => setActiveDayDate(day.date)}
                          onFocus={() => setActiveDayDate(day.date)}
                          onClick={() => setActiveDayDate(day.date)}
                          onKeyDown={(event) =>
                            handleCalendarKeyDown(event, index)
                          }
                        />
                      )
                    })}
                  </div>

                  <div className="calendar-legend">
                    <span className="calendar-legend-item">
                      <span
                        className="calendar-swatch empty"
                        aria-hidden="true"
                      />
                      0 matches
                    </span>
                    <span className="calendar-legend-item">
                      <span
                        className="calendar-swatch win vol-low"
                        aria-hidden="true"
                      />
                      50%+ win (1–2g)
                    </span>
                    <span className="calendar-legend-item">
                      <span
                        className="calendar-swatch win vol-high"
                        aria-hidden="true"
                      />
                      50%+ win (3+g)
                    </span>
                    <span className="calendar-legend-item">
                      <span
                        className="calendar-swatch loss"
                        aria-hidden="true"
                      />
                      &lt;50% loss day
                    </span>
                  </div>
                </>
              )}
            </div>
          </section>

          <div className="insights-two-col">
            <section className="section-block" aria-label="Time of day splits">
              <div className="section-bar">
                <div className="section-bar-left">
                  <h2>Time of day</h2>
                  <span className="section-scope mono-num">{breakdown.tz}</span>
                </div>
              </div>

              <div className="surface-flat table-surface">
                <div className="table-scroll">
                  <table className="heroes-table">
                    <thead>
                      <tr>
                        <th>Window</th>
                        <th className="col-matches">Matches</th>
                        <th className="col-record">Record</th>
                        <th className="col-record">Win %</th>
                      </tr>
                    </thead>
                    <tbody>
                      {breakdown.time_of_day.map((bucket) => {
                        const barWidth =
                          maxTimeMatches > 0 && bucket.matches_played > 0
                            ? Math.max(
                                6,
                                (bucket.matches_played / maxTimeMatches) * 100,
                              )
                            : 0

                        return (
                          <tr key={bucket.key} className="hero-table-row">
                            <td>
                              <div className="insights-label-col">
                                <span className="insights-row-title">
                                  {bucket.label}
                                </span>
                                <span className="insights-row-sub mono-num">
                                  {bucket.hours_label}
                                </span>
                              </div>
                            </td>
                            <td className="hero-cell-metric mono-num">
                              <span>{bucket.matches_played}</span>
                              <div
                                className="micro-bar-track"
                                aria-hidden="true"
                              >
                                <span
                                  className="micro-bar-fill ember"
                                  style={{ width: `${barWidth}%` }}
                                />
                              </div>
                            </td>
                            <td className="hero-cell-record mono-num">
                              <span className="tone-win">{bucket.wins}</span>
                              <span className="record-sep">–</span>
                              <span className="tone-loss">{bucket.losses}</span>
                            </td>
                            <td className="hero-cell-record mono-num">
                              <WinRateCell
                                matchesPlayed={bucket.matches_played}
                                winRate={bucket.win_rate}
                              />
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>

            <section className="section-block" aria-label="Game pace splits">
              <div className="section-bar">
                <div className="section-bar-left">
                  <h2>Game pace</h2>
                </div>
              </div>

              <div className="surface-flat table-surface">
                <div className="table-scroll">
                  <table className="heroes-table">
                    <thead>
                      <tr>
                        <th>Duration</th>
                        <th className="col-matches">Matches</th>
                        <th className="col-record">Avg len</th>
                        <th className="col-record">Win %</th>
                      </tr>
                    </thead>
                    <tbody>
                      {breakdown.game_pace.map((bucket) => {
                        const barWidth =
                          maxPaceMatches > 0 && bucket.matches_played > 0
                            ? Math.max(
                                6,
                                (bucket.matches_played / maxPaceMatches) * 100,
                              )
                            : 0

                        return (
                          <tr key={bucket.key} className="hero-table-row">
                            <td>
                              <div className="insights-label-col">
                                <span className="insights-row-title">
                                  {bucket.label}
                                </span>
                                <span className="insights-row-sub mono-num">
                                  {bucket.wins}W–{bucket.losses}L
                                </span>
                              </div>
                            </td>
                            <td className="hero-cell-metric mono-num">
                              <span>{bucket.matches_played}</span>
                              <div
                                className="micro-bar-track"
                                aria-hidden="true"
                              >
                                <span
                                  className="micro-bar-fill ember"
                                  style={{ width: `${barWidth}%` }}
                                />
                              </div>
                            </td>
                            <td className="hero-cell-record mono-num">
                              {formatDuration(bucket.avg_duration_seconds)}
                            </td>
                            <td className="hero-cell-record mono-num">
                              <WinRateCell
                                matchesPlayed={bucket.matches_played}
                                winRate={bucket.win_rate}
                              />
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          </div>

          <div className="insights-two-col">
            <section
              className="section-block"
              aria-label="Lobby and queue splits"
            >
              <div className="section-bar">
                <div className="section-bar-left">
                  <h2>Lobby &amp; queue splits</h2>
                  {breakdown.lobby_splits.party.unknown_matches > 0 && (
                    <span className="section-scope mono-num">
                      {breakdown.lobby_splits.party.unknown_matches} unknown
                      party
                    </span>
                  )}
                </div>
              </div>

              <div className="surface-flat table-surface">
                <div className="table-scroll">
                  <table className="heroes-table">
                    <thead>
                      <tr>
                        <th>Split</th>
                        <th className="col-matches">Matches</th>
                        <th className="col-record">Record</th>
                        <th className="col-record">Win %</th>
                      </tr>
                    </thead>
                    <tbody>
                      {lobbyRows.map((row) => {
                        const barWidth =
                          maxLobbyMatches > 0 && row.matches_played > 0
                            ? Math.max(
                                6,
                                (row.matches_played / maxLobbyMatches) * 100,
                              )
                            : 0

                        return (
                          <tr key={row.id} className="hero-table-row">
                            <td className="insights-row-title">{row.label}</td>
                            <td className="hero-cell-metric mono-num">
                              <span>{row.matches_played}</span>
                              <div
                                className="micro-bar-track"
                                aria-hidden="true"
                              >
                                <span
                                  className="micro-bar-fill ember"
                                  style={{ width: `${barWidth}%` }}
                                />
                              </div>
                            </td>
                            <td className="hero-cell-record mono-num">
                              <span className="tone-win">{row.wins}</span>
                              <span className="record-sep">–</span>
                              <span className="tone-loss">{row.losses}</span>
                            </td>
                            <td className="hero-cell-record mono-num">
                              <WinRateCell
                                matchesPlayed={row.matches_played}
                                winRate={row.win_rate}
                              />
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>

            <section className="section-block" aria-label="Streak outcomes">
              <div className="section-bar">
                <div className="section-bar-left">
                  <h2>Streak outcomes</h2>
                </div>
              </div>

              <div className="surface-flat table-surface">
                <div className="table-scroll">
                  <table className="heroes-table">
                    <thead>
                      <tr>
                        <th>Prior matches</th>
                        <th className="col-matches">Matches</th>
                        <th className="col-record">Record</th>
                        <th className="col-record">Win %</th>
                      </tr>
                    </thead>
                    <tbody>
                      {breakdown.streak_outcomes.map((bucket) => {
                        const barWidth =
                          maxStreakMatches > 0 && bucket.matches_played > 0
                            ? Math.max(
                                6,
                                (bucket.matches_played / maxStreakMatches) * 100,
                              )
                            : 0

                        return (
                          <tr key={bucket.key} className="hero-table-row">
                            <td className="insights-row-title">
                              {bucket.label}
                            </td>
                            <td className="hero-cell-metric mono-num">
                              <span>{bucket.matches_played}</span>
                              <div
                                className="micro-bar-track"
                                aria-hidden="true"
                              >
                                <span
                                  className="micro-bar-fill ember"
                                  style={{ width: `${barWidth}%` }}
                                />
                              </div>
                            </td>
                            <td className="hero-cell-record mono-num">
                              <span className="tone-win">{bucket.wins}</span>
                              <span className="record-sep">–</span>
                              <span className="tone-loss">{bucket.losses}</span>
                            </td>
                            <td className="hero-cell-record mono-num">
                              <WinRateCell
                                matchesPlayed={bucket.matches_played}
                                winRate={bucket.win_rate}
                              />
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          </div>

          <div className="insights-two-col">
            <section className="section-block" aria-label="Pool climbers">
              <div className="section-bar">
                <div className="section-bar-left">
                  <h2>Pool climbers</h2>
                </div>
              </div>
              <div className="surface-flat table-surface">
                <HighlightHeroTable
                  heroes={breakdown.hero_pool.climbers}
                  kind="climbers"
                  failedHeroImgs={failedHeroImgs}
                  onImageError={(heroId) =>
                    setFailedHeroImgs((prev) => ({ ...prev, [heroId]: true }))
                  }
                  onInspectHeroMatches={onInspectHeroMatches}
                />
              </div>
            </section>

            <section className="section-block" aria-label="Pool traps">
              <div className="section-bar">
                <div className="section-bar-left">
                  <h2>Pool traps</h2>
                </div>
              </div>
              <div className="surface-flat table-surface">
                <HighlightHeroTable
                  heroes={breakdown.hero_pool.traps}
                  kind="traps"
                  failedHeroImgs={failedHeroImgs}
                  onImageError={(heroId) =>
                    setFailedHeroImgs((prev) => ({ ...prev, [heroId]: true }))
                  }
                  onInspectHeroMatches={onInspectHeroMatches}
                />
              </div>
            </section>
          </div>
        </>
      ) : null}
    </div>
  )
}

export default Insights
