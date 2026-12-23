import { useEffect, useState, type FormEvent } from 'react'
import BestHeroCard from './components/BestHeroCard'
import StatCard from './components/StatCard'
import type { PlayerSummary } from './types/player'
import PlayerSearch from './components/PlayerSearch'
import './App.css'

const DEFAULT_ACCOUNT_ID = '909467283'

function App() {
  const [player, setPlayer] = useState<PlayerSummary | null>(null)
  const [accountId, setAccountId] = useState(DEFAULT_ACCOUNT_ID)
  const [searchedId, setSearchedId] = useState(DEFAULT_ACCOUNT_ID)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const controller = new AbortController()

    async function loadPlayerSummary() {
      setLoading(true)
      setError(null)
      setPlayer(null)

      try {
        const response = await fetch(`/api/players/${searchedId}/summary`, {
          signal: controller.signal,
        })

        if (!response.ok) {
          let detail = `The API returned an error (${response.status}).`

          try {
            const errorBody: unknown = await response.json()
            if (
              typeof errorBody === 'object' &&
              errorBody !== null &&
              'detail' in errorBody &&
              typeof errorBody.detail === 'string'
            ) {
              detail = errorBody.detail
            }
          } catch {
            // Keep the status-based message when the response is not JSON.
          }

          throw new Error(detail)
        }

        const data: PlayerSummary = await response.json()
        setPlayer(data)
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return
        }

        setError(
          err instanceof Error
            ? err.message
            : 'Something went wrong while loading this player.',
        )
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      }
    }

    void loadPlayerSummary()

    return () => controller.abort()
  }, [searchedId])

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const normalizedId = accountId.trim()
    if (!/^\d+$/.test(normalizedId)) {
      setError('Enter a valid numeric Dota 2 account ID.')
      return
    }

    setAccountId(normalizedId)
    setSearchedId(normalizedId)
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="#overview" aria-label="Dota Analytics home">
          <span className="brand-mark">D</span>
          <span className="brand-name">
            DOTA<span>ANALYTICS</span>
          </span>
        </a>

        <div className="topbar-meta">
          PERSONAL DASHBOARD
        </div>
      </header>

      <section className="hero-section" id="overview">
      <PlayerSearch
        accountId={accountId}
        loading={loading}
        onAccountIdChange={setAccountId}
        onSubmit={handleSearch}
      />
      </section>

      <div className="section-heading">
        <div>
          <p className="eyebrow">PLAYER REPORT</p>
          <h2>Performance overview</h2>
        </div>
        {player && (
          <div className="account-pill">
            <span>ACCOUNT</span>
            <strong>{player.account_id}</strong>
          </div>
        )}
      </div>

      {error ? (
        <section className="feedback-card error-card" role="alert">
          <div className="feedback-icon">!</div>
          <div>
            <h3>Unable to load player data</h3>
            <p>{error}</p>
            <span>Check that the account ID is correct and the FastAPI server is running.</span>
          </div>
        </section>
      ) : loading ? (
        <section className="stats-grid" aria-label="Loading player statistics" aria-live="polite">
          {['Recent matches', 'Win rate', 'Weekly matches', 'Weekly win rate'].map((label) => (
            <div className="stat-card skeleton-card" key={label}>
              <span className="skeleton-label">{label}</span>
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
              description="Latest 20 matches"
              icon="M"
            />
            <StatCard
              title="Win rate"
              value={`${player.win_rate.toFixed(2)}%`}
              description="Across the recent match sample"
              icon="W"
              progress={player.win_rate}
              accent="gold"
            />
            <StatCard
              title="Weekly matches"
              value={player.weekly_matches}
              description="Matches in the last 7 days"
              icon="7D"
            />
            <StatCard
              title="Weekly win rate"
              value={`${player.weekly_win_rate.toFixed(2)}%`}
              description="Performance over the last 7 days"
              icon="↗"
              progress={player.weekly_win_rate}
              accent="red"
            />
          </section>

          <section className="lower-grid">
            <BestHeroCard hero={player.best_hero} />

            <aside className="context-card">
              <p className="eyebrow">YOUR DATA</p>
              <h3>A quick note on this report</h3>
              <p>
                Your overview combines your latest match sample with matches
                recorded during the past seven days. The best hero section uses
                your available weekly match data.
              </p>
              <div className="context-divider" />
              <div className="context-row">
                <span>Recent sample</span>
                <strong>{player.total_matches} matches</strong>
              </div>
              <div className="context-row">
                <span>Weekly sample</span>
                <strong>{player.weekly_matches} matches</strong>
              </div>
            </aside>
          </section>
        </>
      ) : null}

      <footer className="dashboard-footer">
        <span>DOTA ANALYTICS</span>
        <span>PERSONAL MATCH INSIGHTS</span>
      </footer>
    </main>
  )
}

export default App
