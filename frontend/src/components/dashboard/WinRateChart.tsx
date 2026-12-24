import { useState, type FormEvent } from 'react'
import type { TrendFilter, TrendPoint } from '../../types/player'

type WinRateChartProps = {
  points: TrendPoint[]
  granularity: 'day' | 'week'
  filter: TrendFilter
  loading: boolean
  error: string | null
  onFilterChange: (next: TrendFilter) => void
  onRetry: () => void
}

const PRESET_DAYS: readonly (7 | 14 | 30 | 90)[] = [7, 14, 30, 90]
const Y_TICKS = [100, 75, 50, 25, 0] as const

function formatBucketLabel(isoDate: string): string {
  const parsed = new Date(`${isoDate}T00:00:00Z`)
  if (Number.isNaN(parsed.getTime())) return isoDate
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: '2-digit',
    timeZone: 'UTC',
  }).format(parsed)
}

function toIsoDate(date: Date): string {
  const year = date.getUTCFullYear()
  const month = String(date.getUTCMonth() + 1).padStart(2, '0')
  const day = String(date.getUTCDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function parseDatePart(raw: string): Date | null {
  const trimmed = raw.trim()
  if (!trimmed) return null

  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const dt = new Date(`${trimmed}T00:00:00Z`)
    return Number.isNaN(dt.getTime()) ? null : dt
  }

  const currentYear = new Date().getUTCFullYear()
  const withYear = /\d{4}/.test(trimmed) ? trimmed : `${trimmed}, ${currentYear}`
  const timestamp = Date.parse(`${withYear} UTC`)
  if (Number.isNaN(timestamp)) return null
  return new Date(timestamp)
}

function parseCustomRangeInput(raw: string): TrendFilter | null {
  const trimmed = raw.trim()
  if (!trimmed) return null

  const daysMatch = trimmed.match(/^(\d{1,3})\s*(d|days?)?$/i)
  if (daysMatch) {
    const days = Number(daysMatch[1])
    if (days >= 1 && days <= 365) {
      return { kind: 'custom_days', days, label: `last ${days}d` }
    }
    return null
  }

  const parts = trimmed.split(/\s*(?:-|to|\.\.)\s*/i)
  if (parts.length === 2) {
    const start = parseDatePart(parts[0])
    const end = parseDatePart(parts[1])
    if (start && end && start.getTime() <= end.getTime()) {
      return {
        kind: 'custom_dates',
        startDate: toIsoDate(start),
        endDate: toIsoDate(end),
        label: `${parts[0].trim()} – ${parts[1].trim()}`,
      }
    }
  }

  return null
}

function WinRateChart({
  points,
  granularity,
  filter,
  loading,
  error,
  onFilterChange,
  onRetry,
}: WinRateChartProps) {
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null)
  const [customInput, setCustomInput] = useState('')
  const [customError, setCustomError] = useState<string | null>(null)

  const activePoint =
    points.length > 0
      ? points[
          selectedIndex !== null && selectedIndex < points.length
            ? selectedIndex
            : points.length - 1
        ]
      : null

  function handlePresetClick(days: 7 | 14 | 30 | 90) {
    setSelectedIndex(null)
    setCustomInput('')
    setCustomError(null)
    onFilterChange({ kind: 'preset', days })
  }

  function handleCustomSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const parsed = parseCustomRangeInput(customInput)
    if (!parsed) {
      setCustomError(
        'Enter days (e.g. "45d") or dates (e.g. "Nov 1 - Dec 15" or "2026-10-01 to 2026-12-01").',
      )
      return
    }
    setSelectedIndex(null)
    setCustomError(null)
    onFilterChange(parsed)
  }

  const width = 680
  const height = 166
  const padL = 42
  const padR = 16
  const padT = 16
  const padB = 26
  const plotW = width - padL - padR
  const plotH = height - padT - padB

  const xFor = (index: number) =>
    padL +
    (points.length === 1
      ? plotW / 2
      : (index / (points.length - 1)) * plotW)
  const yFor = (wr: number) =>
    padT + ((100 - Math.min(100, Math.max(0, wr))) / 100) * plotH

  const coords = points.map((point, index) => ({
    ...point,
    label: formatBucketLabel(point.week_start),
    x: xFor(index),
    y: yFor(point.win_rate),
  }))

  const linePoints = coords
    .map((coord) => `${coord.x.toFixed(1)},${coord.y.toFixed(1)}`)
    .join(' ')

  const areaPath =
    coords.length > 0
      ? `M ${coords[0].x.toFixed(1)},${padT + plotH} ` +
        coords
          .map((coord) => `L ${coord.x.toFixed(1)},${coord.y.toFixed(1)}`)
          .join(' ') +
        ` L ${coords[coords.length - 1].x.toFixed(1)},${padT + plotH} Z`
      : ''

  const activeIsWin = activePoint ? activePoint.win_rate >= 50 : true
  const directionSymbol = activeIsWin ? '▲' : '▼'
  const readoutPrefix =
    selectedIndex !== null
      ? granularity === 'day'
        ? 'Day'
        : 'Week of'
      : filter.kind === 'preset'
        ? `Latest (${filter.days}d)`
        : `Custom (${filter.label})`

  return (
    <section className="section-block" aria-label="Win rate trend chart">
      <div className="section-bar">
        <div className="chart-title-group">
          <h2>Win rate trend</h2>
          <p className="chart-readout mono-num" aria-live="polite">
            {loading ? (
              'Loading trend…'
            ) : error ? (
              <span className="tone-loss">Trend data unavailable</span>
            ) : activePoint ? (
              <>
                {readoutPrefix} ({formatBucketLabel(activePoint.week_start)}):{' '}
                <strong className={activeIsWin ? 'tone-win' : 'tone-loss'}>
                  {directionSymbol} {activePoint.win_rate.toFixed(1)}% (
                  {activePoint.wins}W–{activePoint.losses}L)
                </strong>
                , {activePoint.matches_played}{' '}
                {activePoint.matches_played === 1 ? 'game' : 'games'}
              </>
            ) : (
              'No matches in this time window.'
            )}
          </p>
        </div>

        <div className="timeframe-controls">
          <div
            className="timeframe-tabs"
            role="group"
            aria-label="Preset timeframes"
          >
            {PRESET_DAYS.map((days) => {
              const isActive =
                filter.kind === 'preset' && filter.days === days
              return (
                <button
                  key={days}
                  type="button"
                  className={`timeframe-tab${isActive ? ' active' : ''}`}
                  aria-pressed={isActive}
                  onClick={() => handlePresetClick(days)}
                >
                  {days}d
                </button>
              )
            })}
          </div>

          <form className="custom-range-form" onSubmit={handleCustomSubmit}>
            <input
              type="text"
              value={customInput}
              onChange={(event) => setCustomInput(event.target.value)}
              placeholder="45d or Nov 1 - Dec 15"
              aria-label="Custom time range"
            />
            <button type="submit">Go</button>
          </form>
        </div>
      </div>

      {customError && (
        <p className="custom-range-error" role="alert">
          {customError}
        </p>
      )}

      {!customError && filter.kind !== 'preset' && (
        <p className="custom-range-active mono-num">
          Custom window: {filter.label} ({points.length}{' '}
          {granularity === 'day' ? 'daily' : 'weekly'} buckets)
        </p>
      )}

      <div className="surface-flat chart-surface">
        {loading ? (
          <div className="chart-skeleton" aria-hidden="true" />
        ) : error ? (
          <div className="chart-error-box" role="alert">
            <div>
              <strong>Could not load win rate trend</strong>
              <p>{error}</p>
            </div>
            <button type="button" className="retry-btn" onClick={onRetry}>
              Retry
            </button>
          </div>
        ) : points.length === 0 ? (
          <div className="empty-panel-state">
            <p>No matches recorded for this window and mode filter.</p>
            <span>Try 90d, switch mode to All, or sync recent matches.</span>
          </div>
        ) : (
          <div className="chart-svg-wrap">
            <svg
              viewBox={`0 0 ${width} ${height}`}
              className="winrate-svg mono-num"
              role="img"
              aria-label="Win rate percentage over time"
            >
              <defs>
                <linearGradient id="roshanEmberArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#FF8A3D" stopOpacity="0.18" />
                  <stop offset="100%" stopColor="#FF8A3D" stopOpacity="0" />
                </linearGradient>
              </defs>

              {Y_TICKS.map((tick) => {
                const y = yFor(tick)
                const isMid = tick === 50
                return (
                  <g key={tick}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={width - padR}
                      y2={y}
                      stroke={isMid ? '#B5A197' : '#3A2C25'}
                      strokeOpacity={isMid ? 0.55 : 0.45}
                      strokeDasharray={isMid ? '4 4' : undefined}
                    />
                    <text
                      x={padL - 8}
                      y={y + 4}
                      textAnchor="end"
                      fill={isMid ? '#F3E9E2' : '#B5A197'}
                      fontSize="11"
                    >
                      {tick}%
                    </text>
                  </g>
                )
              })}

              {coords.length > 1 && (
                <>
                  <path d={areaPath} fill="url(#roshanEmberArea)" />
                  <polyline
                    fill="none"
                    stroke="#FF8A3D"
                    strokeWidth="2.2"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    points={linePoints}
                  />
                </>
              )}

              {coords.map((coord, index) => {
                const showLabel =
                  coords.length <= 7 ||
                  index === 0 ||
                  index === coords.length - 1 ||
                  index % 2 === 0
                const isPointSelected =
                  selectedIndex === index ||
                  (selectedIndex === null && index === coords.length - 1)
                const isAbove = coord.win_rate >= 50

                return (
                  <g key={coord.week_start}>
                    {showLabel && (
                      <text
                        x={coord.x}
                        y={height - 6}
                        textAnchor="middle"
                        fill="#B5A197"
                        fontSize="11"
                      >
                        {coord.label}
                      </text>
                    )}
                    <circle
                      cx={coord.x}
                      cy={coord.y}
                      r={isPointSelected ? 5.5 : 4.5}
                      fill={isAbove ? '#8FD16A' : '#1A1412'}
                      stroke={isAbove ? '#1A1412' : '#E5556E'}
                      strokeWidth={isAbove ? 1.8 : 2.2}
                      className="chart-dot"
                      tabIndex={0}
                      role="button"
                      aria-label={`${coord.label}: ${coord.win_rate.toFixed(1)}% (${coord.wins} wins, ${coord.losses} losses)`}
                      onMouseEnter={() => setSelectedIndex(index)}
                      onFocus={() => setSelectedIndex(index)}
                      onClick={() => setSelectedIndex(index)}
                    />
                  </g>
                )
              })}
            </svg>
          </div>
        )}
      </div>
    </section>
  )
}

export default WinRateChart
