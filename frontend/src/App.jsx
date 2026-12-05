import { useEffect, useState } from 'react'

function App() {
  const [player, setPlayer] = useState(null)

  useEffect(() => {
    fetch('/api/players/909467283/summary')
      .then(response => {
        if (!response.ok) {
          throw new Error('Failed to fetch player')
        }
        return response.json()
      })
      .then(data => setPlayer(data))
      .catch(error => console.error(error))
  }, [])

  
return (
  <div>
    <h1>Dota 2 Performance Hub</h1>

    {player ? (
      <div>
        <h2>Player Statistics</h2>

        <p>Total Matches: {player.total_matches}</p>
        <p>Win Rate: {player.win_rate}%</p>
        <p>Weekly Matches: {player.weekly_matches}</p>
        <p>Weekly Win Rate: {player.weekly_win_rate}%</p>
      </div>
      
    ) : (
      <p>Loading player statistics...</p>
    )}
  </div>
)
}

export default App