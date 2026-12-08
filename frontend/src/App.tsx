import { useEffect, useState } from 'react'
import StatCard from './components/StatCard'
import type { PlayerSummary } from './types/player'
import BestHeroCard from './components/BestHeroCard'
import './App.css'

function App() {
  const [player, setPlayer] = useState<PlayerSummary | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [accountId, setAccountId] = useState('909467283')
  const [searchedId, setSearchedId] = useState('909467283')
  
  useEffect(() => {
    const controller = new AbortController()

    setPlayer(null)
    setError(null)

    fetch(`/api/players/${searchedId}/summary`,{
      signal: controller.signal
    })
      .then(response => {
        if (!response.ok) {
          throw new Error(`Failed to fetch player: ${response.status}`)
        }
        return response.json()
      })
      .then(data => setPlayer(data))
      .catch(err => {
        if (err.name !== 'AbortError'){
          setError(err.message)
        }
      })
       return () => controller.abort()
  }, [searchedId])

  


return (
  <div className="dashboard">
    <header className="dashboard-header">
      <h1>Dota 2 Performance Hub</h1>
      <p>Track your matches, win rates, and hero performance.</p>
    </header>

    {/* Player Search */}
    <form
      onSubmit={(e) => {
        e.preventDefault()
        setSearchedId(accountId.trim())
      }}
    >
      <input
        type="text"
        value={accountId}
        onChange={(e) => setAccountId(e.target.value)}
        placeholder="Enter Dota 2 Account ID"
        required
      />

      <button type="submit">
        Search Player
      </button>
    </form>

    {/* Error, Player Statistics, or Loading */}
    {error ? (
      <p className="error-message">
        {error}
      </p>
    ) : player ? (
      <div>
        <h2>Player Statistics</h2>

        <div className="stats-grid">
          <StatCard
            title="Total Matches"
            value={player.total_matches}
          />

          <StatCard
            title="Win Rate"
            value={`${player.win_rate}%`}
          />

          <StatCard
            title="Weekly Matches"
            value={player.weekly_matches}
          />

          <StatCard
            title="Weekly Win Rate"
            value={`${player.weekly_win_rate}%`}
          />
        </div>

        <BestHeroCard hero={player.best_hero} />

      </div>
    ) : (
      <p>Loading player statistics...</p>
    )}
  </div>
)}

export default App