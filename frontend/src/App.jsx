import { useEffect, useState } from 'react'
import StatCard from './components/StatCard'
import './App.css'

function App() {
  const [player, setPlayer] = useState(null)
  const [accountId, setAccountId] = useState('909467283')
  const [searchedId, setSearchedId] = useState('909467283')

  useEffect(() => {
    setPlayer(null)

    fetch(`/api/players/${searchedId}/summary`)
      .then(response => {
        if (!response.ok) {
          throw new Error('Failed to fetch player')
        }
        return response.json()
      })
      .then(data => setPlayer(data))
      .catch(error => console.error(error))
  }, [searchedId])

  

return (
  <div className="dashboard">
    <header className="dashboard-header">
      <h1>Dota 2 Performance Hub</h1>
    </header>
    
    <form onSubmit={(e) => {
    e.preventDefault()
    setSearchedId(accountId.trim())
  }}>
    <input
      type="text"
      value={accountId}
      onChange={(e) => setAccountId(e.target.value)}
      placeholder="Enter Dota 2 Account ID"
      required
    />

  <button type="submit">Search Player</button>
</form>

    {player ? (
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
      </div>
    ) : (
      <p>Loading player statistics...</p>
    )}
  </div>
)

}

export default App