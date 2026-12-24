import { useEffect, useState, type FormEvent } from 'react'
import type { PlayerSummary } from './types/player'
import Overview from './pages/Overview'
import './App.css'

const DEFAULT_ACCOUNT_ID = '909467283'

function isPlayerSummary(value: unknown): value is PlayerSummary {
  if (typeof value !== 'object' || value === null) {
    return false
  }

  return (
    'account_id' in value &&
    typeof value.account_id === 'number' &&
    'total_matches' in value &&
    typeof value.total_matches === 'number' &&
    'win_rate' in value &&
    typeof value.win_rate === 'number' &&
    'weekly_matches' in value &&
    typeof value.weekly_matches === 'number' &&
    'weekly_win_rate' in value &&
    typeof value.weekly_win_rate === 'number' &&
    'best_hero' in value
  )
}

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

        const data: unknown = await response.json()
        if (!isPlayerSummary(data)) {
          throw new Error('The API returned an unexpected player summary format.')
        }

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
    <Overview
      player={player}
      accountId={accountId}
      loading={loading}
      error={error}
      onAccountIdChange={setAccountId}
      onSearch={handleSearch}
    />
  )
}

export default App
