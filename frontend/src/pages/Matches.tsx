import { useState, type FormEvent } from 'react'
import PrivateProfileNotice from '../components/dashboard/PrivateProfileNotice'
import type {
  HeroStat,
  HeroWindowFilter,
  MatchItem,
  MatchPartyFilter,
  MatchResultFilter,
  MatchSideFilter,
  MatchSortMetric,
  PlayerSummary,
  QueueMode,
  SortDirection,
} from '../types/player'
import {
  formatWindowLabel,
  getAttributeMeta,
  getHeroAbbr,
  getWindowSelectValue,
  parseCustomDaysInput,
  PRESET_HERO_WINDOWS,
} from '../utils/heroMeta'

const QUEUE_MODES: readonly { value: QueueMode; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'ranked', label: 'Ranked' },
  { value: 'unranked', label: 'Unranked' },
  { value: 'turbo', label: 'Turbo' },
]

const RESULT_OPTIONS: readonly { value: MatchResultFilter; label: string }[] = [
  { value: 'all', label: 'All results' },
  { value: 'win', label: 'Won' },
  { value: 'loss', label: 'Lost' },
]

const SIDE_OPTIONS: readonly { value: MatchSideFilter; label: string }[] = [
  { value: 'all', label: 'All sides' },
  { value: 'radiant', label: 'Radiant' },
  { value: 'dire', label: 'Dire' },
]

const PARTY_OPTIONS: readonly { value: MatchPartyFilter; label: string }[] = [
  { value: 'all', label: 'All lobbies' },
  { value: 'solo', label: 'Solo' },
  { value: 'party', label: 'Party' },
]

type MatchesProps = {
  player: PlayerSummary
  matches: MatchItem[]
  total: number
  limit: number
  offset: number
  heroOptions: HeroStat[]
  heroOptionsError: string | null
  mode: QueueMode
  result: MatchResultFilter
  side: MatchSideFilter
  party: MatchPartyFilter
  heroId: number | null
  windowFilter: HeroWindowFilter
  sortBy: MatchSortMetric
  sortDir: SortDirection
  loading: boolean
  error: string | null
  syncing: boolean
  onModeChange: (mode: QueueMode) => void
  onResultChange: (result: MatchResultFilter) => void
  onSideChange: (side: MatchSideFilter) => void
  onPartyChange: (party: MatchPartyFilter) => void
  onHeroIdChange: (heroId: number | null) => void
  onWindowChange: (windowFilter: HeroWindowFilter) => void
  onSortChange: (sortBy: MatchSortMetric) => void
  onOffsetChange: (offset: number) => void
  onResetFilters: () => void
  onRetry: () => void
  onSync: () => void
}

function SortArrow({ ascending }: { ascending: boolean }) {
  return (
    <svg
      width="9"
      height="9"
      viewBox="0 0 12 12"
      fill="currentColor"
      aria-hidden="true"
    >
      <path
        d={
          ascending
            ? 'M6 2.5L10.5 9.5H1.5L6 2.5Z'
            : 'M6 9.5L1.5 2.5H10.5L6 9.5Z'
        }
      />
    </svg>
  )
}

function ChevronIcon({ direction }: { direction: 'prev' | 'next' }) {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 12 12"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
    >
      <path
        d={
          direction === 'prev'
            ? 'M7.5 2.5L4 6L7.5 9.5'
            : 'M4.5 2.5L8 6L4.5 9.5'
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

function formatMatchTimestamp(iso: string): string {
  const parsed = new Date(iso)
  if (Number.isNaN(parsed.getTime())) return '—'
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(parsed)
}

function formatPartyLabel(match: MatchItem): string {
  if (match.is_party === null) return 'Unknown lobby'
  if (!match.is_party) return 'Solo'
  if (match.party_size !== null && match.party_size > 1) {
    return `Party (${match.party_size})`
  }
  return 'Party'
}

function Matches({
  player,
  matches,
  total,
  limit,
  offset,
  heroOptions,
  heroOptionsError,
  mode,
  result,
  side,
  party,
  heroId,
  windowFilter,
  sortBy,
  sortDir,
  loading,
  error,
  syncing,
  onModeChange,
  onResultChange,
  onSideChange,
  onPartyChange,
  onHeroIdChange,
  onWindowChange,
  onSortChange,
  onOffsetChange,
  onResetFilters,
  onRetry,
  onSync,
}: MatchesProps) {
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

  const maxDuration = matches.reduce(
    (highest, match) => Math.max(highest, match.duration_seconds ?? 0),
    0,
  )

  const selectValue = getWindowSelectValue(windowFilter, customOpen)
  const isCustomActive = selectValue === 'custom'
  const hasFilters =
    mode !== 'all' ||
    result !== 'all' ||
    side !== 'all' ||
    party !== 'all' ||
    heroId !== null ||
    !(windowFilter.kind === 'days' && windowFilter.days === 90)

  const sortedHeroOptions = [...heroOptions].sort((a, b) =>
    a.hero_name.localeCompare(b.hero_name),
  )
  const hasSelectedHeroOption =
    heroId === null ||
    sortedHeroOptions.some((hero) => hero.hero_id === heroId)

  const isOutOfRange = total > 0 && matches.length === 0 && offset >= total
  const pageFrom = total > 0 && matches.length > 0 ? offset + 1 : 0
  const pageTo = matches.length > 0 ? offset + matches.length : 0
  const canPrev = offset > 0 && !loading
  const canNext = !isOutOfRange && offset + limit < total && !loading
  const prevOffset = isOutOfRange
    ? Math.max(0, Math.floor((total - 1) / limit) * limit)
    : Math.max(0, offset - limit)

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

  function ariaSortFor(
    col: MatchSortMetric,
  ): 'ascending' | 'descending' | 'none' {
    if (sortBy !== col) return 'none'
    return sortDir === 'asc' ? 'ascending' : 'descending'
  }

  return (
    <div className="overview-stack">
      <section className="heroes-pool-header" aria-label="Matches context">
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
              <h1>Matches</h1>
              <span className="heroes-pool-player">
                {displayName}{' '}
                <span className="mono-num">#{player.account_id}</span>
              </span>
            </div>

            <div className="heroes-pool-summary mono-num">
              <span>
                <strong>{total}</strong> {total === 1 ? 'match' : 'matches'} (
                {formatWindowLabel(windowFilter).toLowerCase()})
              </span>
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

      <section className="heroes-filter-bar" aria-label="Match filters">
        <div className="heroes-filter-controls">
          <label className="sr-only" htmlFor="matches-result-filter">
            Filter matches by result
          </label>
          <select
            id="matches-result-filter"
            className="roshan-select"
            value={result}
            onChange={(event) => {
              const val = event.target.value
              if (val === 'all' || val === 'win' || val === 'loss') {
                onResultChange(val)
              }
            }}
          >
            {RESULT_OPTIONS.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>

          <label className="sr-only" htmlFor="matches-side-filter">
            Filter matches by team side
          </label>
          <select
            id="matches-side-filter"
            className="roshan-select"
            value={side}
            onChange={(event) => {
              const val = event.target.value
              if (val === 'all' || val === 'radiant' || val === 'dire') {
                onSideChange(val)
              }
            }}
          >
            {SIDE_OPTIONS.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>

          <label className="sr-only" htmlFor="matches-party-filter">
            Filter matches by lobby party size
          </label>
          <select
            id="matches-party-filter"
            className="roshan-select"
            value={party}
            onChange={(event) => {
              const val = event.target.value
              if (val === 'all' || val === 'solo' || val === 'party') {
                onPartyChange(val)
              }
            }}
          >
            {PARTY_OPTIONS.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>

          <label className="sr-only" htmlFor="matches-hero-filter">
            Filter matches by hero
          </label>
          <select
            id="matches-hero-filter"
            className="roshan-select"
            value={heroId !== null ? String(heroId) : 'all'}
            onChange={(event) => {
              const val = event.target.value
              if (val === 'all') {
                onHeroIdChange(null)
              } else {
                const parsed = Number(val)
                if (Number.isInteger(parsed) && parsed > 0) {
                  onHeroIdChange(parsed)
                }
              }
            }}
          >
            <option value="all">All heroes</option>
            {!hasSelectedHeroOption && heroId !== null && (
              <option value={String(heroId)}>Hero #{heroId}</option>
            )}
            {sortedHeroOptions.map((hero) => (
              <option key={hero.hero_id} value={String(hero.hero_id)}>
                {hero.hero_name} ({hero.matches_played})
              </option>
            ))}
          </select>

          <label className="sr-only" htmlFor="matches-window-filter">
            Match history time window
          </label>
          <select
            id="matches-window-filter"
            className="roshan-select"
            value={selectValue}
            onChange={(event) => handleWindowSelect(event.target.value)}
          >
            <option value="7">Last 7 days</option>
            <option value="14">Last 14 days</option>
            <option value="30">Last 30 days</option>
            <option value="90">Last 90 days</option>
            <option value="all">All stored</option>
            <option value="custom">
              {windowFilter.kind === 'days' &&
              !PRESET_HERO_WINDOWS.some((d) => d === windowFilter.days)
                ? `Custom (${windowFilter.days}d)`
                : 'Custom days…'}
            </option>
          </select>

          {hasFilters && (
            <button
              type="button"
              className="matches-reset-btn"
              onClick={() => {
                setCustomOpen(false)
                setCustomError(null)
                onResetFilters()
              }}
            >
              Reset filters
            </button>
          )}
        </div>

        {isCustomActive && (
          <form className="hero-custom-days-form" onSubmit={handleCustomSubmit}>
            <label htmlFor="matches-custom-days">Custom days (1–365):</label>
            <input
              id="matches-custom-days"
              type="text"
              inputMode="numeric"
              value={customDaysInput}
              onChange={(event) => setCustomDaysInput(event.target.value)}
              placeholder="e.g. 45"
            />
            <button type="submit">Apply</button>
          </form>
        )}

        {heroOptionsError && (
          <p className="custom-range-error" role="alert">
            Hero filter list unavailable: {heroOptionsError}
          </p>
        )}

        {customError && (
          <p className="custom-range-error" role="alert">
            {customError}
          </p>
        )}
      </section>

      <section
        className="surface-flat table-surface"
        aria-label="Match history scoreboard"
      >
        {loading ? (
          <div className="hero-skeleton-list" aria-live="polite">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((row) => (
              <span
                key={row}
                className="skeleton-line"
                style={{ width: '100%', height: 38, marginTop: 0 }}
              />
            ))}
          </div>
        ) : error ? (
          <div className="chart-error-box" role="alert">
            <div>
              <strong>Could not load matches</strong>
              <p>{error}</p>
            </div>
            <button type="button" className="retry-btn" onClick={onRetry}>
              Retry
            </button>
          </div>
        ) : isOutOfRange ? (
          <div className="empty-panel-state">
            <p>
              Page out of range (offset {offset} of {total}{' '}
              {total === 1 ? 'match' : 'matches'}).
            </p>
            <div className="empty-panel-action">
              <button
                type="button"
                className="retry-btn"
                onClick={() => onOffsetChange(0)}
              >
                First page
              </button>
            </div>
          </div>
        ) : matches.length === 0 ? (
          <div className="empty-panel-state">
            <p>
              {hasFilters
                ? 'No matches match the active filters.'
                : `No matches recorded in ${formatWindowLabel(windowFilter).toLowerCase()}.`}
            </p>
            {hasFilters && (
              <div className="empty-panel-action">
                <button
                  type="button"
                  className="retry-btn"
                  onClick={() => {
                    setCustomOpen(false)
                    setCustomError(null)
                    onResetFilters()
                  }}
                >
                  Reset filters
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="table-scroll">
            <table className="heroes-table matches-table">
              <thead>
                <tr>
                  <th className="col-hero">Hero</th>
                  <th className="col-result" aria-sort={ariaSortFor('date')}>
                    <button
                      type="button"
                      className={`sort-th-btn${sortBy === 'date' ? ' active' : ''}`}
                      onClick={() => onSortChange('date')}
                    >
                      Result / Date
                      {sortBy === 'date' && (
                        <SortArrow ascending={sortDir === 'asc'} />
                      )}
                    </button>
                  </th>
                  <th className="col-type">Type / Side</th>
                  <th
                    className="col-duration"
                    aria-sort={ariaSortFor('duration')}
                  >
                    <button
                      type="button"
                      className={`sort-th-btn${sortBy === 'duration' ? ' active' : ''}`}
                      onClick={() => onSortChange('duration')}
                    >
                      Duration
                      {sortBy === 'duration' && (
                        <SortArrow ascending={sortDir === 'asc'} />
                      )}
                    </button>
                  </th>
                  <th className="col-match-kda" aria-sort={ariaSortFor('kda')}>
                    <button
                      type="button"
                      className={`sort-th-btn${sortBy === 'kda' ? ' active' : ''}`}
                      onClick={() => onSortChange('kda')}
                    >
                      KDA
                      {sortBy === 'kda' && (
                        <SortArrow ascending={sortDir === 'asc'} />
                      )}
                    </button>
                  </th>
                  <th className="col-kda-num" aria-sort={ariaSortFor('kills')}>
                    <button
                      type="button"
                      className={`sort-th-btn sort-th-right${sortBy === 'kills' ? ' active' : ''}`}
                      onClick={() => onSortChange('kills')}
                    >
                      K
                      {sortBy === 'kills' && (
                        <SortArrow ascending={sortDir === 'asc'} />
                      )}
                    </button>
                  </th>
                  <th className="col-kda-num" aria-sort={ariaSortFor('deaths')}>
                    <button
                      type="button"
                      className={`sort-th-btn sort-th-right${sortBy === 'deaths' ? ' active' : ''}`}
                      onClick={() => onSortChange('deaths')}
                    >
                      D
                      {sortBy === 'deaths' && (
                        <SortArrow ascending={sortDir === 'asc'} />
                      )}
                    </button>
                  </th>
                  <th
                    className="col-kda-num"
                    aria-sort={ariaSortFor('assists')}
                  >
                    <button
                      type="button"
                      className={`sort-th-btn sort-th-right${sortBy === 'assists' ? ' active' : ''}`}
                      onClick={() => onSortChange('assists')}
                    >
                      A
                      {sortBy === 'assists' && (
                        <SortArrow ascending={sortDir === 'asc'} />
                      )}
                    </button>
                  </th>
                </tr>
              </thead>

              <tbody>
                {matches.map((match) => {
                  const attr = getAttributeMeta(match.primary_attr)
                  const showImage =
                    match.hero_image !== null && !failedHeroImgs[match.hero_id]
                  const durPct =
                    match.duration_seconds !== null && maxDuration > 0
                      ? Math.max(
                          8,
                          (match.duration_seconds / maxDuration) * 100,
                        )
                      : 0
                  const hasKdaParts =
                    match.kills !== null &&
                    match.deaths !== null &&
                    match.assists !== null
                  const kdaSum = hasKdaParts
                    ? (match.kills ?? 0) +
                      (match.deaths ?? 0) +
                      (match.assists ?? 0)
                    : 0

                  const isHeroFiltered = heroId === match.hero_id

                  return (
                    <tr key={match.match_id} className="hero-table-row">
                      <td className="hero-cell-name">
                        <div className="hero-identity">
                          <button
                            type="button"
                            className={`hero-drilldown-btn${isHeroFiltered ? ' active' : ''}`}
                            aria-label={`Filter matches by ${match.hero_name}`}
                            aria-pressed={isHeroFiltered}
                            onClick={() =>
                              onHeroIdChange(
                                isHeroFiltered ? null : match.hero_id,
                              )
                            }
                          >
                            <span
                              className="hero-row-portrait"
                              title={`${match.hero_name} (${attr.label})`}
                            >
                              <span
                                className="hero-attr-strip"
                                style={{ backgroundColor: attr.color }}
                                aria-hidden="true"
                              />
                              {showImage && match.hero_image ? (
                                <img
                                  src={match.hero_image}
                                  alt=""
                                  width={46}
                                  height={26}
                                  loading="lazy"
                                  onError={() =>
                                    setFailedHeroImgs((prev) => ({
                                      ...prev,
                                      [match.hero_id]: true,
                                    }))
                                  }
                                />
                              ) : (
                                <span
                                  className="hero-row-abbr mono-num"
                                  style={{ color: attr.color }}
                                >
                                  {getHeroAbbr(match.hero_name)}
                                </span>
                              )}
                            </span>
                            <span className="hero-row-name">
                              {match.hero_name}
                            </span>
                          </button>

                          <span className="hero-row-sub mono-num">
                            <span style={{ color: attr.color }}>
                              {attr.code}
                            </span>
                            <a
                              href={`https://www.opendota.com/matches/${match.match_id}`}
                              target="_blank"
                              rel="noreferrer"
                              className="match-id-link"
                            >
                              #{match.match_id}
                            </a>
                          </span>
                        </div>
                      </td>

                      <td className="match-cell-result">
                        <div className="match-cell-stack">
                          <span
                            className={`match-result-label ${match.is_win ? 'tone-win' : 'tone-loss'}`}
                          >
                            <svg
                              width="8"
                              height="8"
                              viewBox="0 0 12 12"
                              fill="currentColor"
                              className="trend-icon"
                              aria-hidden="true"
                            >
                              <path
                                d={
                                  match.is_win
                                    ? 'M6 2.5L10.5 9.5H1.5L6 2.5Z'
                                    : 'M6 9.5L1.5 2.5H10.5L6 9.5Z'
                                }
                              />
                            </svg>
                            {match.is_win ? 'Won' : 'Lost'}
                          </span>
                          <span
                            className={`match-cell-sub mono-num${sortBy === 'date' ? ' active-metric-hl' : ''}`}
                          >
                            {formatMatchTimestamp(match.played_at)}
                          </span>
                        </div>
                      </td>

                      <td className="match-cell-type">
                        <div className="match-cell-stack">
                          <span className="match-type-primary">
                            {match.mode_label}
                          </span>
                          <span className="match-cell-sub">
                            {formatPartyLabel(match)},{' '}
                            {match.side === 'radiant' ? 'Radiant' : 'Dire'}
                          </span>
                        </div>
                      </td>

                      <td className="match-cell-duration mono-num">
                        <div
                          className={
                            sortBy === 'duration'
                              ? 'active-metric-hl'
                              : undefined
                          }
                        >
                          {formatDuration(match.duration_seconds)}
                        </div>
                        {match.duration_seconds !== null && (
                          <div className="micro-bar-track" aria-hidden="true">
                            <span
                              className="micro-bar-fill ember"
                              style={{ width: `${durPct}%` }}
                            />
                          </div>
                        )}
                      </td>

                      <td className="match-cell-kda mono-num">
                        <div
                          className={
                            sortBy === 'kda' ? 'active-metric-hl' : undefined
                          }
                        >
                          {match.kda !== null ? match.kda.toFixed(2) : '—'}
                        </div>
                        {hasKdaParts && kdaSum > 0 && (
                          <div
                            className="kda-seg-track"
                            aria-label={`Kills ${match.kills}, deaths ${match.deaths}, assists ${match.assists}`}
                          >
                            <span
                              className="kda-seg-k"
                              style={{
                                width: `${((match.kills ?? 0) / kdaSum) * 100}%`,
                              }}
                            />
                            <span
                              className="kda-seg-d"
                              style={{
                                width: `${((match.deaths ?? 0) / kdaSum) * 100}%`,
                              }}
                            />
                            <span
                              className="kda-seg-a"
                              style={{
                                width: `${((match.assists ?? 0) / kdaSum) * 100}%`,
                              }}
                            />
                          </div>
                        )}
                      </td>

                      <td
                        className={`match-cell-num mono-num${sortBy === 'kills' ? ' active-metric-hl' : ''}`}
                      >
                        {match.kills !== null ? match.kills : '—'}
                      </td>

                      <td
                        className={`match-cell-num mono-num${sortBy === 'deaths' ? ' active-metric-hl' : ''}`}
                      >
                        {match.deaths !== null ? match.deaths : '—'}
                      </td>

                      <td
                        className={`match-cell-num mono-num${sortBy === 'assists' ? ' active-metric-hl' : ''}`}
                      >
                        {match.assists !== null ? match.assists : '—'}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        {!loading && !error && total > 0 && (
          <div className="pagination-bar" aria-label="Match history pagination">
            <span className="mono-num">
              {isOutOfRange
                ? `Page out of range (${total} ${total === 1 ? 'match' : 'matches'})`
                : `Showing ${pageFrom}–${pageTo} of ${total} matches`}
            </span>
            <div className="pagination-actions">
              <button
                type="button"
                className="page-btn"
                disabled={!canPrev}
                onClick={() => onOffsetChange(prevOffset)}
              >
                <ChevronIcon direction="prev" />
                Previous
              </button>
              <button
                type="button"
                className="page-btn"
                disabled={!canNext}
                onClick={() => onOffsetChange(offset + limit)}
              >
                Next
                <ChevronIcon direction="next" />
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  )
}

export default Matches
