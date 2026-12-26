import SavedAccountsBar from '../components/dashboard/SavedAccountsBar'
import PlayerSearch from '../components/layout/PlayerSearch'
import type { SavedAccount } from '../types/player'

const CAPABILITY_ROWS: readonly { view: string; coverage: string }[] = [
  {
    view: 'Overview',
    coverage:
      'Recent form, rank medal bracket, win-rate trend, and standout hero patterns.',
  },
  {
    view: 'Heroes',
    coverage:
      'Full hero pool with attribute filters, custom windows, and 7-metric sorting.',
  },
  {
    view: 'Matches',
    coverage:
      'Paginated scoreboard with result, side, party, hero, and duration filters.',
  },
  {
    view: 'Insights',
    coverage:
      '90-day activity calendar, time-of-day splits, game pace, and streak outcomes.',
  },
]

interface LandingProps {
  accountId: string
  loading: boolean
  error: string | null
  savedAccounts: SavedAccount[]
  removedAccount: SavedAccount | null
  onAccountIdChange: (value: string) => void
  onSelectAccount: (accountId: string, label?: string) => void
  onTogglePinAccount: (accountId: string) => void
  onRemoveSavedAccount: (accountId: string) => void
  onUndoRemoveAccount: () => void
}

function Landing({
  accountId,
  loading,
  error,
  savedAccounts,
  removedAccount,
  onAccountIdChange,
  onSelectAccount,
  onTogglePinAccount,
  onRemoveSavedAccount,
  onUndoRemoveAccount,
}: LandingProps) {
  const showSavedSection = savedAccounts.length > 0 || removedAccount !== null

  return (
    <div className="landing-shell">
      <div className="landing-hero">
        <h1 className="landing-title">Roshan Pit</h1>
        <p className="landing-subtitle">
          Search any Dota 2 player by Steam persona name, 32-bit Friend ID, or
          64-bit Steam ID.
        </p>
      </div>

      <PlayerSearch
        accountId={accountId}
        loading={loading}
        variant="landing"
        onAccountIdChange={onAccountIdChange}
        onSelectAccount={onSelectAccount}
      />

      {error && (
        <div className="landing-error" role="alert">
          {error}
        </div>
      )}

      {showSavedSection && (
        <div className="landing-saved-section">
          <SavedAccountsBar
            accounts={savedAccounts}
            activeAccountId={null}
            onSelect={onSelectAccount}
            onTogglePin={onTogglePinAccount}
            onRemove={onRemoveSavedAccount}
          />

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
        </div>
      )}

      <section
        className="surface-flat landing-capabilities"
        aria-label="Dashboard views"
      >
        <table className="landing-cap-table">
          <thead>
            <tr>
              <th scope="col" className="col-view">
                View
              </th>
              <th scope="col">Coverage</th>
            </tr>
          </thead>
          <tbody>
            {CAPABILITY_ROWS.map((row) => (
              <tr key={row.view}>
                <td className="cap-view">{row.view}</td>
                <td>{row.coverage}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  )
}

export default Landing
