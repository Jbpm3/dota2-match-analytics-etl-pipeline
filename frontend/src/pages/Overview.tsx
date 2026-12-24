import type { FormEvent } from 'react'
import Navbar from '../components/layout/Navbar'
import PlayerSearch from '../components/layout/PlayerSearch'
import StatCard from '../components/dashboard/StatCard'
import BestHeroCard from '../components/dashboard/BestHeroCard'
import type { PlayerSummary } from '../types/player'

interface OverviewProps {
  player: PlayerSummary | null
  accountId: string
  loading: boolean
  error: string | null
  onAccountIdChange: (value: string) => void
  onSearch: (event: FormEvent<HTMLFormElement>) => void
}

function getWinRateTone(matches: number, winRate: number) {
  if (matches === 0 || !Number.isFinite(winRate)) {
    return 'neutral' as const
  }

  return winRate >= 50 ? ('win' as const) : ('loss' as const)
}

function formatWinRate(matches: number, winRate: number) {
  if (matches === 0 || !Number.isFinite(winRate)) {
    return 'No data'
  }

  return `${winRate.toFixed(2)}%`
}

function Overview({
  player,
  accountId,
  loading,
  error,
  onAccountIdChange,
  onSearch,
}: OverviewProps) {
  return (
    <main className="app-shell" id="overview">
      <header className="topbar">
        <Navbar />
        <PlayerSearch
          accountId={accountId}
          loading={loading}
          onAccountIdChange={onAccountIdChange}
          onSubmit={onSearch}
        />
      </header>

      <div className="section-heading">
        <div>
          <p className="eyebrow">Player report</p>
          <h1>Performance overview</h1>
        </div>

        {player && (
          <div className="account-pill">
            <span>Account ID</span>
            <strong>{player.account_id}</strong>
          </div>
        )}
      </div>

      {error ? (
        <section className="panel feedback-card error-card" role="alert">
          <div className="feedback-icon" aria-hidden="true">!</div>
          <div>
            <h2>Unable to load player data</h2>
            <p>{error}</p>
            <span>
              Check that the account ID is correct and the FastAPI server is running.
            </span>
          </div>
        </section>
      ) : loading ? (
        <section
          className="stats-grid"
          aria-label="Loading player statistics"
          aria-live="polite"
        >
          {[
            'Recent matches',
            'Win rate',
            'Weekly matches',
            'Weekly win rate',
          ].map((label) => (
            <div className="stat-card skeleton-card" key={label}>
              <span className="skeleton-label" />
              <span className="skeleton-value" />
              <span className="skeleton-line" />
            </div>
          ))}
        </section>
      ) : player ? (
        <>
          <section className="stats-grid" aria-label="Player statistics">
            <StatCard
              title="Recent matches"
              value={player.total_matches}
              description="Latest 20 match sample"
            />

            <StatCard
              title="Win rate, last 20"
              value={formatWinRate(player.total_matches, player.win_rate)}
              description={
                player.total_matches > 0
                  ? `Across ${player.total_matches} recent matches`
                  : 'No recent matches recorded'
              }
              progress={player.total_matches > 0 ? player.win_rate : undefined}
              tone={getWinRateTone(player.total_matches, player.win_rate)}
            />

            <StatCard
              title="Matches, 7 days"
              value={player.weekly_matches}
              description="Recorded in the last 7 days"
            />

            <StatCard
              title="Weekly win rate"
              value={formatWinRate(player.weekly_matches, player.weekly_win_rate)}
              description={
                player.weekly_matches > 0
                  ? `Across ${player.weekly_matches} matches this week`
                  : 'No matches in the last 7 days'
              }
              progress={player.weekly_matches > 0 ? player.weekly_win_rate : undefined}
              tone={getWinRateTone(player.weekly_matches, player.weekly_win_rate)}
            />
          </section>

          <section className="lower-grid">
            <BestHeroCard hero={player.best_hero} />

            <aside className="panel context-card">
              <p className="eyebrow">Sample windows</p>
              <h2>Report scope</h2>

              <p>
                Summary metrics combine the latest 20 matches with activity from
                the past 7 days.
              </p>

              <div className="context-divider" />

              <div className="context-row">
                <span>Recent sample</span>
                <strong>{player.total_matches} matches</strong>
              </div>

              <div className="context-row">
                <span>7-day window</span>
                <strong>{player.weekly_matches} matches</strong>
              </div>
            </aside>
          </section>
        </>
      ) : null}

      <footer className="dashboard-footer" />
    </main>
  )
}

export default Overview
