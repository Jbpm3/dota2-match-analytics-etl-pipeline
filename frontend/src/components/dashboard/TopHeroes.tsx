import { useState, type FormEvent } from 'react'
import type {
  HeroSortMetric,
  HeroStat,
  HeroWindowFilter,
} from '../../types/player'
import HeroRow from './HeroRow'

type TopHeroesProps = {
  heroes: HeroStat[]
  sortBy: HeroSortMetric
  windowFilter: HeroWindowFilter
  loading: boolean
  error: string | null
  onSortChange: (sortBy: HeroSortMetric) => void
  onWindowChange: (windowFilter: HeroWindowFilter) => void
  onRetry: () => void
}

const SORT_OPTIONS: readonly { value: HeroSortMetric; label: string }[] = [
  { value: 'win_rate', label: 'Sort: Win rate' },
  { value: 'matches', label: 'Sort: Matches played' },
  { value: 'net_wins', label: 'Sort: Net wins (+/−)' },
  { value: 'kda', label: 'Sort: Avg KDA' },
  { value: 'kills', label: 'Sort: Avg kills' },
  { value: 'low_deaths', label: 'Sort: Fewest deaths' },
  { value: 'recent', label: 'Sort: Recently played' },
]

const PRESET_WINDOWS = [7, 14, 30, 90] as const

const TRAILING_COL_LABELS: Record<HeroSortMetric, string> = {
  win_rate: 'Record',
  matches: 'Record',
  net_wins: 'Net +/−',
  kda: 'Avg KDA',
  kills: 'Avg K',
  low_deaths: 'Avg D',
  recent: 'Last played',
}

function isHeroSortMetric(value: string): value is HeroSortMetric {
  return SORT_OPTIONS.some((option) => option.value === value)
}

function getWindowSelectValue(filter: HeroWindowFilter, customOpen: boolean): string {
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

function TopHeroes({
  heroes,
  sortBy,
  windowFilter,
  loading,
  error,
  onSortChange,
  onWindowChange,
  onRetry,
}: TopHeroesProps) {
  const [customOpen, setCustomOpen] = useState(false)
  const [customDaysInput, setCustomDaysInput] = useState('')
  const [customError, setCustomError] = useState<string | null>(null)

  const maxMatches = heroes.reduce(
    (highest, hero) => Math.max(highest, hero.matches_played),
    0,
  )

  const selectValue = getWindowSelectValue(windowFilter, customOpen)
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

  return (
    <section className="section-block" aria-label="Top heroes">
      <div className="section-bar">
        <div className="section-bar-left">
          <h2>Top heroes</h2>
          <span className="section-scope">{formatWindowLabel(windowFilter)}</span>
        </div>

        <div className="hero-table-controls">
          <label className="sr-only" htmlFor="top-heroes-window">
            Top heroes time window
          </label>
          <select
            id="top-heroes-window"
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

          <label className="sr-only" htmlFor="top-heroes-sort">
            Sort top heroes by
          </label>
          <select
            id="top-heroes-sort"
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
        </div>
      </div>

      {isCustomActive && (
        <form className="hero-custom-days-form" onSubmit={handleCustomSubmit}>
          <label htmlFor="hero-custom-days-input">Custom days (1–365):</label>
          <input
            id="hero-custom-days-input"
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

      <div className="surface-flat table-surface">
        {loading ? (
          <div className="hero-skeleton-list" aria-live="polite">
            {[1, 2, 3, 4].map((row) => (
              <span
                key={row}
                className="skeleton-line"
                style={{ width: '100%', height: 32, marginTop: 0 }}
              />
            ))}
          </div>
        ) : error ? (
          <div className="chart-error-box" role="alert">
            <div>
              <strong>Could not load hero stats</strong>
              <p>{error}</p>
            </div>
            <button type="button" className="retry-btn" onClick={onRetry}>
              Retry
            </button>
          </div>
        ) : heroes.length === 0 ? (
          <div className="empty-panel-state">
            <p>No heroes recorded in {formatWindowLabel(windowFilter).toLowerCase()}.</p>
            <span>Widen the timeframe dropdown or switch the mode filter above.</span>
          </div>
        ) : (
          <div className="table-scroll">
            <table className="heroes-table">
              <thead>
                <tr>
                  <th>Hero</th>
                  <th className="col-matches">Matches</th>
                  <th className="col-winrate">Win %</th>
                  <th className="col-record">{TRAILING_COL_LABELS[sortBy]}</th>
                </tr>
              </thead>
              <tbody>
                {heroes.map((hero) => (
                  <HeroRow
                    key={hero.hero_id}
                    hero={hero}
                    maxMatches={maxMatches}
                    sortBy={sortBy}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  )
}

export default TopHeroes
