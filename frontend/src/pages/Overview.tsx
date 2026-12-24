import Navbar from '../components/layout/Navbar'
import PlayerSearch from '../components/layout/PlayerSearch'
import SavedAccountsBar from '../components/dashboard/SavedAccountsBar'
import PlayerHeader from '../components/dashboard/PlayerHeader'
import WinRateChart from '../components/dashboard/WinRateChart'
import TopHeroes from '../components/dashboard/TopHeroes'
import InsightsPanel from '../components/dashboard/InsightsPanel'
import type {
  HeroSortMetric,
  HeroStat,
  HeroWindowFilter,
  InsightItem,
  PlayerSummary,
  QueueMode,
  SavedAccount,
  TrendFilter,
  TrendPoint,
} from '../types/player'

const QUEUE_MODES: readonly { value: QueueMode; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'ranked', label: 'Ranked' },
  { value: 'unranked', label: 'Unranked' },
  { value: 'turbo', label: 'Turbo' },
]

interface OverviewProps {
  player: PlayerSummary | null
  trends: TrendPoint[]
  trendGranularity: 'day' | 'week'
  trendFilter: TrendFilter
  trendsLoading: boolean
  trendsError: string | null
  heroes: HeroStat[]
  heroSortBy: HeroSortMetric
  heroWindow: HeroWindowFilter
  heroesLoading: boolean
  heroesError: string | null
  insights: InsightItem[]
  accountId: string
  activeAccountId: string
  savedAccounts: SavedAccount[]
  removedAccount: SavedAccount | null
  mode: QueueMode
  loading: boolean
  syncing: boolean
  error: string | null
  syncNotice: string | null
  onAccountIdChange: (value: string) => void
  onSelectAccount: (accountId: string, label?: string) => void
  onTogglePinAccount: (accountId: string) => void
  onRemoveSavedAccount: (accountId: string) => void
  onUndoRemoveAccount: () => void
  onModeChange: (mode: QueueMode) => void
  onTrendFilterChange: (filter: TrendFilter) => void
  onHeroSortChange: (sortBy: HeroSortMetric) => void
  onHeroWindowChange: (windowFilter: HeroWindowFilter) => void
  onRetryOverview: () => void
  onRetryTrends: () => void
  onRetryHeroes: () => void
  onSync: () => void
}

function Overview({
  player,
  trends,
  trendGranularity,
  trendFilter,
  trendsLoading,
  trendsError,
  heroes,
  heroSortBy,
  heroWindow,
  heroesLoading,
  heroesError,
  insights,
  accountId,
  activeAccountId,
  savedAccounts,
  removedAccount,
  mode,
  loading,
  syncing,
  error,
  syncNotice,
  onAccountIdChange,
  onSelectAccount,
  onTogglePinAccount,
  onRemoveSavedAccount,
  onUndoRemoveAccount,
  onModeChange,
  onTrendFilterChange,
  onHeroSortChange,
  onHeroWindowChange,
  onRetryOverview,
  onRetryTrends,
  onRetryHeroes,
  onSync,
}: OverviewProps) {
  return (
    <main className="app-shell" id="overview">
      <header className="topbar">
        <Navbar />
        <PlayerSearch
          accountId={accountId}
          loading={loading}
          onAccountIdChange={onAccountIdChange}
          onSelectAccount={onSelectAccount}
        />
      </header>

      {error ? (
        <section className="surface-flat feedback-card error-card" role="alert">
          <div className="feedback-body">
            <h2>Unable to load player data</h2>
            <p>{error}</p>
            <span>
              Check that the account ID is public on OpenDota, PostgreSQL is
              running, and the FastAPI server is reachable.
            </span>
          </div>
          <button
            type="button"
            className="retry-btn"
            onClick={onRetryOverview}
          >
            Retry
          </button>
        </section>
      ) : loading ? (
        <div className="overview-stack" aria-live="polite">
          <div className="player-banner-skeleton" aria-hidden="true">
            <span className="skeleton-avatar" />
            <div className="skeleton-banner-lines">
              <span className="skeleton-value" />
              <span className="skeleton-line" />
            </div>
          </div>
          <div className="chart-skeleton" aria-hidden="true" />
        </div>
      ) : player ? (
        <div className="overview-stack">
          <PlayerHeader player={player} syncing={syncing} onSync={onSync} />

          <div className="sub-bar">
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

            <SavedAccountsBar
              accounts={savedAccounts}
              activeAccountId={activeAccountId}
              onSelect={onSelectAccount}
              onTogglePin={onTogglePinAccount}
              onRemove={onRemoveSavedAccount}
            />
          </div>

          {removedAccount && (
            <div className="undo-bar" role="status" aria-live="polite">
              <span>
                Removed <strong>{removedAccount.label}</strong> from saved
                accounts.
              </span>
              <button
                type="button"
                className="undo-btn"
                onClick={onUndoRemoveAccount}
              >
                Undo
              </button>
            </div>
          )}

          {syncNotice && (
            <div className="sync-notice" role="status" aria-live="polite">
              {syncNotice}
            </div>
          )}

          {player.stored_matches === 0 && (
            <div
              className="private-profile-notice"
              role="status"
              aria-live="polite"
            >
              <div>
                <strong>No public matches found in the last 90 days</strong>
                <p>
                  This account either has no recent matches or has{' '}
                  <code>Expose Public Match Data</code> turned off in Dota 2 (
                  <code>Settings &gt; Social</code>). Once enabled, click{' '}
                  <strong>Sync now</strong> above.
                </p>
              </div>
              <button
                type="button"
                className="retry-btn"
                disabled={syncing}
                onClick={onSync}
              >
                {syncing ? 'Syncing…' : 'Sync now'}
              </button>
            </div>
          )}

          <WinRateChart
            points={trends}
            granularity={trendGranularity}
            filter={trendFilter}
            loading={trendsLoading}
            error={trendsError}
            onFilterChange={onTrendFilterChange}
            onRetry={onRetryTrends}
          />

          <div className="dotabuff-grid">
            <TopHeroes
              heroes={heroes}
              sortBy={heroSortBy}
              windowFilter={heroWindow}
              loading={heroesLoading}
              error={heroesError}
              onSortChange={onHeroSortChange}
              onWindowChange={onHeroWindowChange}
              onRetry={onRetryHeroes}
            />
            <InsightsPanel insights={insights} loading={false} />
          </div>
        </div>
      ) : null}

      <footer className="dashboard-footer" />
    </main>
  )
}

export default Overview
