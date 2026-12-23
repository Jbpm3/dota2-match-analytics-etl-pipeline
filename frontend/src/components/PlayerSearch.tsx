import type { FormEvent } from 'react'

type PlayerSearchProps = {
  accountId: string
  loading: boolean
  onAccountIdChange: (value: string) => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
}

function PlayerSearch({
  accountId,
  loading,
  onAccountIdChange,
  onSubmit,
}: PlayerSearchProps) {
  return (
    <form className="player-search" onSubmit={onSubmit}>
      <label htmlFor="account-id">DOTA 2 ACCOUNT ID</label>

      <div className="search-control">
        <input
          id="account-id"
          type="text"
          inputMode="numeric"
          pattern="[0-9]+"
          value={accountId}
          onChange={(event) => onAccountIdChange(event.target.value)}
          placeholder="Enter account ID"
          aria-describedby="search-hint"
          required
        />

        <button type="submit" disabled={loading}>
          {loading ? 'Loading…' : 'Analyze'}
          <span aria-hidden="true">↗</span>
        </button>
      </div>

      <p id="search-hint">
        Look up your player statistics using your Steam account ID.
      </p>
    </form>
  )
}

export default PlayerSearch
