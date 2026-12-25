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
  player: PlayerSummary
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
  activeAccountId: string
  savedAccounts: SavedAccount[]
  removedAccount: SavedAccount | null
  mode: QueueMode
  syncing: boolean
  syncNotice: string | null
  syncError: string | null
  onSelectAccount: (accountId: string, label?: string) => void
  onTogglePinAccount: (accountId: string) => void
  onRemoveSavedAccount: (accountId: string) => void
  onUndoRemoveAccount: () => void
  onModeChange: (mode: QueueMode) => void
  onTrendFilterChange: (filter: TrendFilter) => void
  onHeroSortChange: (sortBy: HeroSortMetric) => void
  onHeroWindowChange: (windowFilter: HeroWindowFilter) => void
  onInspectHeroMatches: (heroId: number) => void
  onRetryTrends: () => void
  onRetryHeroes: () => void
  onSync: () => void
  onDismissSyncError: () => void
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
  activeAccountId,
  savedAccounts,
  removedAccount,
  mode,
  syncing,
  syncNotice,
  syncError,
  onSelectAccount,
  onTogglePinAccount,
  onRemoveSavedAccount,
  onUndoRemoveAccount,
  onModeChange,
  onTrendFilterChange,
  onHeroSortChange,
  onHeroWindowChange,
  onInspectHeroMatches,
  onRetryTrends,
  onRetryHeroes,
  onSync,
  onDismissSyncError,
}: OverviewProps) {
  return (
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
            Removed <strong>{removedAccount.label}</strong> from saved accounts.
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

      {syncError && (
        <div className="sync-error" role="alert">
          <span>
            <strong>Sync failed:</strong> {syncError}
          </span>
          <div className="sync-error-actions">
            <button
              type="button"
              className="retry-btn"
              disabled={syncing}
              onClick={onSync}
            >
              {syncing ? 'Syncing…' : 'Retry sync'}
            </button>
            <button
              type="button"
              className="sync-dismiss-btn"
              aria-label="Dismiss sync error"
              title="Dismiss sync error"
              onClick={onDismissSyncError}
            >
              <svg
                width="12"
                height="12"
                viewBox="0 0 12 12"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                aria-hidden="true"
              >
                <path d="M2.5 2.5L9.5 9.5M9.5 2.5L2.5 9.5" />
              </svg>
            </button>
          </div>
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
          onInspectHeroMatches={onInspectHeroMatches}
          onRetry={onRetryHeroes}
        />
        <InsightsPanel insights={insights} loading={false} />
      </div>
    </div>
  )
}

export default Overview
