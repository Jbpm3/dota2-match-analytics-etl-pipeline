import type { InsightItem } from '../../types/player'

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
      <path d={up ? 'M6 2.5L10.5 9.5H1.5L6 2.5Z' : 'M6 9.5L1.5 2.5H10.5L6 9.5Z'} />
    </svg>
  )
}

type InsightsPanelProps = {
  insights: InsightItem[]
  loading: boolean
  error: string | null
  onRetry: () => void
}

function InsightsPanel({
  insights,
  loading,
  error,
  onRetry,
}: InsightsPanelProps) {
  return (
    <section className="section-block" aria-label="Match patterns">
      <div className="section-bar">
        <div className="section-bar-left">
          <h2>Match patterns</h2>
          <span className="section-scope">Last 90 days</span>
        </div>
      </div>

      <div className="surface-flat patterns-surface">
        {loading ? (
          <div className="insights-skeleton-list" aria-live="polite">
            {[1, 2, 3].map((row) => (
              <div key={row} className="insight-skeleton-row">
                <span className="skeleton-label" />
                <span className="skeleton-line" style={{ width: '90%' }} />
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="chart-error-box" role="alert">
            <div>
              <strong>Could not load match patterns</strong>
              <p>{error}</p>
            </div>
            <button type="button" className="retry-btn" onClick={onRetry}>
              Retry
            </button>
          </div>
        ) : insights.length === 0 ? (
          <div className="empty-panel-state">
            <p>Not enough matches yet for pattern analysis.</p>
          </div>
        ) : (
          <div className="patterns-ledger">
            {insights.map((item) => {
              const isTrap = item.key === 'hero_pool_trap'
              const isWin = item.win_rate >= 50
              const metricClass =
                item.tone === 'neutral'
                  ? 'pattern-metric-neutral'
                  : isWin
                    ? 'tone-win'
                    : 'tone-loss'

              if (item.buckets && item.buckets.length > 0) {
                return (
                  <article key={item.key} className="pattern-row pattern-row-pace">
                    <div className="pattern-pace-header">
                      <h3>{item.title}</h3>
                      <span>Win %</span>
                    </div>
                    <div className="pace-rows">
                      {item.buckets.map((bucket) => {
                        const bucketTone =
                          bucket.win_rate >= 50 ? 'win' : 'loss'
                        return (
                          <div key={bucket.label} className="pace-row">
                            <div className="pace-row-top mono-num">
                              <span className="pace-label">
                                {bucket.label} ({bucket.wins}W–{bucket.losses}L)
                              </span>
                              <strong className={`tone-${bucketTone}`}>
                                {bucket.win_rate.toFixed(1)}%
                              </strong>
                            </div>
                            <div className="micro-bar-track" aria-hidden="true">
                              <span
                                className={`micro-bar-fill ${bucketTone}`}
                                style={{
                                  width: `${Math.min(100, Math.max(4, bucket.win_rate))}%`,
                                }}
                              />
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </article>
                )
              }

              return (
                <article key={item.key} className="pattern-row">
                  <div className="pattern-copy-col">
                    <h3 className={isTrap ? 'tone-loss' : undefined}>
                      {item.title}
                    </h3>
                    <p>{item.text}</p>
                  </div>
                  <span className={`pattern-metric mono-num ${metricClass}`}>
                    {item.tone !== 'neutral' && <TrendArrow up={isWin} />}
                    {item.win_rate.toFixed(1)}%
                  </span>
                </article>
              )
            })}
          </div>
        )}
      </div>
    </section>
  )
}

export default InsightsPanel
