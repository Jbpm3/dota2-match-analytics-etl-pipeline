import type { SavedAccount } from '../../types/player'

type SavedAccountsBarProps = {
  accounts: SavedAccount[]
  activeAccountId: string
  onSelect: (accountId: string) => void
  onTogglePin: (accountId: string) => void
  onRemove: (accountId: string) => void
}

function PinIcon({ filled }: { filled: boolean }) {
  return (
    <svg
      width="11"
      height="11"
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={filled ? '1.5' : '2'}
      aria-hidden="true"
    >
      <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
    </svg>
  )
}

function CloseIcon() {
  return (
    <svg
      width="10"
      height="10"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M18 6L6 18M6 6l12 12" />
    </svg>
  )
}

function SavedAccountsBar({
  accounts,
  activeAccountId,
  onSelect,
  onTogglePin,
  onRemove,
}: SavedAccountsBarProps) {
  if (accounts.length === 0) {
    return null
  }

  const sorted = [...accounts].sort(
    (a, b) => Number(b.pinned) - Number(a.pinned),
  )

  return (
    <div className="saved-accounts-bar" aria-label="Saved accounts">
      {sorted.map((account) => {
        const isActive = account.accountId === activeAccountId

        return (
          <div
            key={account.accountId}
            className={`saved-account-item${isActive ? ' active' : ''}`}
          >
            <button
              type="button"
              className={`saved-pin-btn${account.pinned ? ' pinned' : ''}`}
              aria-label={
                account.pinned
                  ? `Unpin ${account.label}`
                  : `Pin ${account.label}`
              }
              title={account.pinned ? 'Unpin account' : 'Pin account'}
              onClick={() => onTogglePin(account.accountId)}
            >
              <PinIcon filled={account.pinned} />
            </button>

            <button
              type="button"
              className="saved-select-btn"
              onClick={() => onSelect(account.accountId)}
            >
              {account.label}
            </button>

            {accounts.length > 1 && (
              <button
                type="button"
                className="saved-remove-btn"
                aria-label={`Remove ${account.label}`}
                title="Remove from saved accounts"
                onClick={() => onRemove(account.accountId)}
              >
                <CloseIcon />
              </button>
            )}
          </div>
        )
      })}
    </div>
  )
}

export default SavedAccountsBar
