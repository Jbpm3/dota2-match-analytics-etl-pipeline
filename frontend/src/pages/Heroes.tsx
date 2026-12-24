import { useState, type FormEvent } from 'react'
import type {
  HeroSortMetric,
  HeroStat,
  HeroWindowFilter,
  PlayerSummary,
  QueueMode,
} from '../types/player'

type AttributeFilter = 'all' | 'str' | 'agi' | 'int' | 'uni'

const QUEUE_MODES: readonly { value: QueueMode; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'ranked', label: 'Ranked' },
  { value: 'unranked', label: 'Unranked' },
  { value: 'turbo', label: 'Turbo' },
]

const ATTRIBUTE_TABS: readonly {
  value: AttributeFilter
  label: string
  color?: string
}[] = [
  { value: 'all', label: 'All attrs' },
  { value: 'str', label: 'STR', color: 'var(--color-strength)' },
  { value: 'agi', label: 'AGI', color: 'var(--color-agility)' },
  { value: 'int', label: 'INT', color: 'var(--color-intelligence)' },
  { value: 'uni', label: 'UNI', color: 'var(--color-universal)' },
]

const SORT_OPTIONS: readonly { value: HeroSortMetric; label: string }[] = [
  { value: 'matches', label: 'Sort: Matches played' },
  { value: 'win_rate', label: 'Sort: Win rate' },
  { value: 'net_wins', label: 'Sort: Net wins (+/−)' },
  { value: 'kda', label: 'Sort: Avg KDA' },
  { value: 'kills', label: 'Sort: Avg kills' },
  { value: 'low_deaths', label: 'Sort: Fewest deaths' },
  { value: 'recent', label: 'Sort: Recently played' },
]

const PRESET_WINDOWS = [7, 14, 30, 90] as const

type HeroesProps = {
  player: PlayerSummary
  heroes: HeroStat[]
  mode: QueueMode
  sortBy: HeroSortMetric
  windowFilter: HeroWindowFilter
  loading: boolean
  error: string | null
  onModeChange: (mode: QueueMode) => void
  onSortChange: (sortBy: HeroSortMetric) => void
  onWindowChange: (windowFilter: HeroWindowFilter) => void
  onRetry: () => void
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

function getInitials(name: string): string {
  const cleaned = name.trim()
  if (!cleaned) return 'D2'
  const words = cleaned.split(/\s+/)
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase()
  }
  return cleaned.slice(0, 2).toUpperCase()
}

function getHeroAbbr(name: string): string {
  const cleaned = name.replace(/[^a-zA-Z0-9\s]/g, '').trim()
  if (!cleaned) return '??'
  const parts = cleaned.split(/\s+/)
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
  }
  return cleaned.slice(0, 3).toUpperCase()
}

function getAttributeMeta(primaryAttr: string | null): {
  code: string
  filterKey: Exclude<AttributeFilter, 'all'> | null
  label: string
  color: string
} {
  switch (primaryAttr) {
    case 'str':
      return {
        code: 'STR',
        filterKey: 'str',
        label: 'Strength',
        color: 'var(--color-strength)',
      }
    case 'agi':
      return {
        code: 'AGI',
        filterKey: 'agi',
        label: 'Agility',
        color: 'var(--color-agility)',
      }
    case 'int':
      return {
        code: 'INT',
        filterKey: 'int',
        label: 'Intelligence',
        color: 'var(--color-intelligence)',
      }
    case 'all':
      return {
        code: 'UNI',
        filterKey: 'uni',
        label: 'Universal',
        color: 'var(--color-universal)',
      }
    default:
      return {
        code: '—',
        filterKey: null,
        label: 'Hero',
        color: 'var(--color-muted)',
      }
  }
}

function formatShortDate(iso: string | null): string {
  if (!iso) return '—'
  const parsed = new Date(iso)
  if (Number.isNaN(parsed.getTime())) return '—'
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
  }).format(parsed)
}

function isHeroSortMetric(value: string): value is HeroSortMetric {
  return SORT_OPTIONS.some((option) => option.value === value)
}

function getWindowSelectValue(
  filter: HeroWindowFilter,
  customOpen: boolean,
): string {
  if (customOpen) return 'custom'
  if (filter.kind === 'all') return 'all'
  if (PRESET_WINDOWS.some((days) => days === filter.days)) {
    return String(filter.days)
  }
  return 'custom'
}

function formatWindowLabel(filter: HeroWindowFilter): string {
  if (filter.kind === 'all') return 'All stored'
  return `Last ${filter.days} ${filter.days === 1 ? 'day' : 'days'}`
}

function Heroes({
  player,
  heroes,
  mode,
  sortBy,
  windowFilter,
  loading,
  error,
  onModeChange,
  onSortChange,
  onWindowChange,
  onRetry,
}: HeroesProps) {
  const [attrFilter, setAttrFilter] = useState<AttributeFilter>('all')
  const [minGamesOnly, setMinGamesOnly] = useState(false)
  const [heroSearch, setHeroSearch] = useState('')
  const [customOpen, setCustomOpen] = useState(false)
  const [customDaysInput, setCustomDaysInput] = useState('')
  const [customError, setCustomError] = useState<string | null>(null)
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null)
  const [failedHeroImgs, setFailedHeroImgs] = useState<Record<number, boolean>>(
    {},
  )

  const displayName =
    player.profile?.persona_name?.trim() || `Account #${player.account_id}`
  const avatarUrl = player.profile?.avatar_url ?? null
  const showAvatar = avatarUrl !== null && failedAvatarUrl !== avatarUrl

  const normalizedQuery = heroSearch.trim().toLowerCase()
  const filteredHeroes = heroes.filter((hero) => {
    const attrMeta = getAttributeMeta(hero.primary_attr)
    if (attrFilter !== 'all' && attrMeta.filterKey !== attrFilter) {
      return false
    }
    if (minGamesOnly && !hero.qualified) {
      return false
    }
    if (normalizedQuery && !hero.hero_name.toLowerCase().includes(normalizedQuery)) {
      return false
    }
    return true
  })

  const maxMatches = filteredHeroes.reduce(
    (highest, hero) => Math.max(highest, hero.matches_played),
    0,
  )
  const maxKda = filteredHeroes.reduce(
    (highest, hero) => Math.max(highest, hero.avg_kda ?? 0),
    0,
  )

  const qualifiedHeroes = filteredHeroes.filter((hero) => hero.qualified)
  const topClimber = [...qualifiedHeroes].sort(
    (a, b) => b.win_rate - a.win_rate || b.matches_played - a.matches_played,
  )[0]
  const poolTrap = [...filteredHeroes]
    .filter((hero) => hero.matches_played >= 5 && hero.win_rate < 45)
    .sort(
      (a, b) => b.matches_played - a.matches_played || a.win_rate - b.win_rate,
    )[0]

  const selectValue = getWindowSelectValue(windowFilter, customOpen)
  const isCustomActive = selectValue === 'custom'
  const hasLocalFilters =
    attrFilter !== 'all' || minGamesOnly || normalizedQuery.length > 0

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
    const match = customDaysInput.trim().match(/^(\d{1,3})\s*(d|days?)?$/i)
    if (!match) {
      setCustomError('Enter a number of days from 1 to 365 (e.g. 45).')
      return
    }
    const parsed = Number(match[1])
    if (parsed < 1 || parsed > 365) {
      setCustomError('Custom window must be between 1 and 365 days.')
      return
    }
    setCustomError(null)
    setCustomOpen(false)
    onWindowChange({ kind: 'days', days: parsed })
  }

  function resetLocalFilters() {
    setAttrFilter('all')
    setMinGamesOnly(false)
    setHeroSearch('')
  }

  const isKdaColActive =
    sortBy === 'kda' || sortBy === 'kills' || sortBy === 'low_deaths'

  return (
    <div className="overview-stack">
      <section className="heroes-pool-header" aria-label="Hero pool context">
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
              <h1>Hero Pool</h1>
              <span className="heroes-pool-player">
                {displayName}{' '}
                <span className="mono-num">#{player.account_id}</span>
              </span>
            </div>

            <div className="heroes-pool-summary mono-num">
              <span>
                <strong>{filteredHeroes.length}</strong>{' '}
                {filteredHeroes.length === 1 ? 'hero' : 'heroes'} (
                {formatWindowLabel(windowFilter).toLowerCase()})
              </span>
              {topClimber && (
                <span>
                  Top climber:{' '}
                  <strong className="tone-win">
                    {topClimber.hero_name} {topClimber.win_rate.toFixed(1)}%
                  </strong>{' '}
                  ({topClimber.matches_played}g)
                </span>
              )}
              {poolTrap && (
                <span>
                  Pool trap:{' '}
                  <strong className="tone-loss">
                    {poolTrap.hero_name} {poolTrap.win_rate.toFixed(1)}%
                  </strong>{' '}
                  ({poolTrap.matches_played}g)
                </span>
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

      <section className="heroes-filter-bar" aria-label="Hero pool filters">
        <div className="heroes-filter-top">
          <div
            className="mode-tabs"
            role="group"
            aria-label="Primary attribute filter"
          >
            {ATTRIBUTE_TABS.map((tab) => {
              const isActive = attrFilter === tab.value
              return (
                <button
                  key={tab.value}
                  type="button"
                  className={`mode-tab${isActive ? ' active' : ''}`}
                  aria-pressed={isActive}
                  onClick={() => setAttrFilter(tab.value)}
                >
                  {tab.color && (
                    <span
                      className="attr-pip"
                      style={{ backgroundColor: tab.color }}
                      aria-hidden="true"
                    />
                  )}
                  {tab.label}
                </button>
              )
            })}
          </div>

          <label className="heroes-check-label">
            <input
              type="checkbox"
              checked={minGamesOnly}
              onChange={(event) => setMinGamesOnly(event.target.checked)}
            />
            <span>3+ games only</span>
          </label>
        </div>

        <div className="heroes-filter-controls">
          <label className="sr-only" htmlFor="heroes-tab-window">
            Hero pool time window
          </label>
          <select
            id="heroes-tab-window"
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
              !PRESET_WINDOWS.some((d) => d === windowFilter.days)
                ? `Custom (${windowFilter.days}d)`
                : 'Custom days…'}
            </option>
          </select>

          <label className="sr-only" htmlFor="heroes-tab-sort">
            Sort hero pool by metric
          </label>
          <select
            id="heroes-tab-sort"
            className="roshan-select"
            value={sortBy}
            onChange={(event) => {
              if (isHeroSortMetric(event.target.value)) {
                onSortChange(event.target.value)
              }
            }}
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>

          <label className="sr-only" htmlFor="heroes-tab-search">
            Filter heroes by name
          </label>
          <input
            id="heroes-tab-search"
            type="text"
            className="heroes-filter-input"
            value={heroSearch}
            onChange={(event) => setHeroSearch(event.target.value)}
            placeholder="Filter hero…"
          />
        </div>

        {isCustomActive && (
          <form className="hero-custom-days-form" onSubmit={handleCustomSubmit}>
            <label htmlFor="heroes-tab-custom-days">Custom days (1–365):</label>
            <input
              id="heroes-tab-custom-days"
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

      <section
        className="surface-flat table-surface"
        aria-label="Hero pool statistics table"
      >
        {loading ? (
          <div className="hero-skeleton-list" aria-live="polite">
            {[1, 2, 3, 4, 5, 6].map((row) => (
              <span
                key={row}
                className="skeleton-line"
                style={{ width: '100%', height: 34, marginTop: 0 }}
              />
            ))}
          </div>
        ) : error ? (
          <div className="chart-error-box" role="alert">
            <div>
              <strong>Could not load hero pool</strong>
              <p>{error}</p>
            </div>
            <button type="button" className="retry-btn" onClick={onRetry}>
              Retry
            </button>
          </div>
        ) : filteredHeroes.length === 0 ? (
          <div className="empty-panel-state">
            <p>
              {hasLocalFilters
                ? 'No heroes match the active attribute, sample, or search filters.'
                : `No heroes recorded in ${formatWindowLabel(windowFilter).toLowerCase()}.`}
            </p>
            <span>
              {hasLocalFilters
                ? 'Clear the local filters or widen the timeframe above.'
                : 'Try switching to Last 90 days, All stored, or All game modes.'}
            </span>
            {hasLocalFilters && (
              <div className="empty-panel-action">
                <button
                  type="button"
                  className="retry-btn"
                  onClick={resetLocalFilters}
                >
                  Reset filters
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="table-scroll">
            <table className="heroes-table heroes-pool-table">
              <thead>
                <tr>
                  <th>Hero</th>
                  <th
                    className="col-matches"
                    aria-sort={sortBy === 'matches' ? 'descending' : 'none'}
                  >
                    <button
                      type="button"
                      className={`sort-th-btn${sortBy === 'matches' ? ' active' : ''}`}
                      onClick={() => onSortChange('matches')}
                    >
                      Matches
                      {sortBy === 'matches' && <SortArrow ascending={false} />}
                    </button>
                  </th>
                  <th
                    className="col-winrate"
                    aria-sort={sortBy === 'win_rate' ? 'descending' : 'none'}
                  >
                    <button
                      type="button"
                      className={`sort-th-btn${sortBy === 'win_rate' ? ' active' : ''}`}
                      onClick={() => onSortChange('win_rate')}
                    >
                      Win %
                      {sortBy === 'win_rate' && <SortArrow ascending={false} />}
                    </button>
                  </th>
                  <th
                    className="col-kda"
                    aria-sort={
                      isKdaColActive
                        ? sortBy === 'low_deaths'
                          ? 'ascending'
                          : 'descending'
                        : 'none'
                    }
                  >
                    <button
                      type="button"
                      className={`sort-th-btn${isKdaColActive ? ' active' : ''}`}
                      onClick={() => onSortChange('kda')}
                    >
                      Avg KDA
                      {isKdaColActive && (
                        <SortArrow ascending={sortBy === 'low_deaths'} />
                      )}
                    </button>
                  </th>
                  <th
                    className="col-record"
                    aria-sort={sortBy === 'net_wins' ? 'descending' : 'none'}
                  >
                    <button
                      type="button"
                      className={`sort-th-btn sort-th-right${sortBy === 'net_wins' ? ' active' : ''}`}
                      onClick={() => onSortChange('net_wins')}
                    >
                      {sortBy === 'net_wins' ? 'Record / Net' : 'Record'}
                      {sortBy === 'net_wins' && <SortArrow ascending={false} />}
                    </button>
                  </th>
                  <th
                    className="col-last-played"
                    aria-sort={sortBy === 'recent' ? 'descending' : 'none'}
                  >
                    <button
                      type="button"
                      className={`sort-th-btn sort-th-right${sortBy === 'recent' ? ' active' : ''}`}
                      onClick={() => onSortChange('recent')}
                    >
                      Last played
                      {sortBy === 'recent' && <SortArrow ascending={false} />}
                    </button>
                  </th>
                </tr>
              </thead>

              <tbody>
                {filteredHeroes.map((hero) => {
                  const attr = getAttributeMeta(hero.primary_attr)
                  const isWin = hero.win_rate >= 50
                  const toneClass = isWin ? 'win' : 'loss'
                  const isTrap = hero.matches_played >= 5 && hero.win_rate < 45
                  const showImage =
                    hero.hero_image !== null && !failedHeroImgs[hero.hero_id]
                  const matchBarWidth =
                    maxMatches > 0
                      ? Math.max(6, (hero.matches_played / maxMatches) * 100)
                      : 0
                  const wrBarWidth = Math.min(
                    100,
                    Math.max(hero.win_rate === 0 ? 5 : hero.win_rate, 0),
                  )
                  const kdaBarWidth =
                    hero.avg_kda !== null && maxKda > 0
                      ? Math.max(8, (hero.avg_kda / maxKda) * 100)
                      : 0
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
                          <div
                            className="hero-row-portrait"
                            title={`${hero.hero_name} (${attr.label})`}
                          >
                            <span
                              className="hero-attr-strip"
                              style={{ backgroundColor: attr.color }}
                              aria-hidden="true"
                            />
                            {showImage && hero.hero_image ? (
                              <img
                                src={hero.hero_image}
                                alt={hero.hero_name}
                                width={46}
                                height={26}
                                loading="lazy"
                                onError={() =>
                                  setFailedHeroImgs((prev) => ({
                                    ...prev,
                                    [hero.hero_id]: true,
                                  }))
                                }
                              />
                            ) : (
                              <span
                                className="hero-row-abbr mono-num"
                                style={{ color: attr.color }}
                              >
                                {getHeroAbbr(hero.hero_name)}
                              </span>
                            )}
                          </div>

                          <div className="hero-name-stack">
                            <span className="hero-row-name">
                              {hero.hero_name}
                            </span>
                            <span className="hero-row-sub mono-num">
                              <span style={{ color: attr.color }}>
                                {attr.code}
                              </span>
                              {!hero.qualified && (
                                <span className="low-sample-note">
                                  (&lt;3g)
                                </span>
                              )}
                              {isTrap && (
                                <span className="trap-hero-note">Trap</span>
                              )}
                            </span>
                          </div>
                        </div>
                      </td>

                      <td className="hero-cell-metric mono-num">
                        <div
                          className={
                            sortBy === 'matches' ? 'active-metric-hl' : undefined
                          }
                        >
                          {hero.matches_played}
                        </div>
                        <div className="micro-bar-track" aria-hidden="true">
                          <span
                            className="micro-bar-fill ember"
                            style={{ width: `${matchBarWidth}%` }}
                          />
                        </div>
                      </td>

                      <td className="hero-cell-metric mono-num">
                        <div className={`hero-wr-num ${toneClass}`}>
                          {hero.win_rate.toFixed(1)}%
                        </div>
                        <div
                          className="micro-bar-track"
                          role="progressbar"
                          aria-label={`${hero.hero_name} win rate`}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={Math.round(hero.win_rate)}
                        >
                          <span
                            className={`micro-bar-fill ${toneClass}`}
                            style={{ width: `${wrBarWidth}%` }}
                          />
                        </div>
                      </td>

                      <td className="hero-cell-metric mono-num">
                        {hero.avg_kda !== null ? (
                          <>
                            <div className="kda-top">
                              <span
                                className={
                                  sortBy === 'kda'
                                    ? 'active-metric-hl'
                                    : undefined
                                }
                              >
                                {hero.avg_kda.toFixed(2)}
                              </span>
                              <span className="kda-split">
                                <span
                                  className={
                                    sortBy === 'kills'
                                      ? 'active-metric-hl'
                                      : undefined
                                  }
                                >
                                  {hero.avg_kills !== null
                                    ? hero.avg_kills.toFixed(1)
                                    : '—'}
                                </span>
                                /
                                <span
                                  className={
                                    sortBy === 'low_deaths'
                                      ? 'active-metric-hl'
                                      : undefined
                                  }
                                >
                                  {hero.avg_deaths !== null
                                    ? hero.avg_deaths.toFixed(1)
                                    : '—'}
                                </span>
                                /
                                {hero.avg_assists !== null
                                  ? hero.avg_assists.toFixed(1)
                                  : '—'}
                              </span>
                            </div>
                            <div className="micro-bar-track" aria-hidden="true">
                              <span
                                className="micro-bar-fill gold"
                                style={{ width: `${kdaBarWidth}%` }}
                              />
                            </div>
                          </>
                        ) : (
                          <span className="muted-val">—</span>
                        )}
                      </td>

                      <td className="hero-cell-record mono-num">
                        <div>
                          <span className="tone-win">{hero.wins}</span>
                          <span className="record-sep">-</span>
                          <span className="tone-loss">{hero.losses}</span>
                        </div>
                        {sortBy === 'net_wins' && (
                          <span className={`net-inline ${netTone}`}>
                            {netSign}
                            {hero.net_wins} net
                          </span>
                        )}
                      </td>

                      <td className="hero-cell-last-played mono-num">
                        <span
                          className={
                            sortBy === 'recent'
                              ? 'active-metric-hl'
                              : 'muted-val'
                          }
                        >
                          {formatShortDate(hero.last_played_at)}
                        </span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}

export default Heroes
