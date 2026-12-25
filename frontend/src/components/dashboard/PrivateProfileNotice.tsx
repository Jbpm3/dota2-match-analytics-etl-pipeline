type PrivateProfileNoticeProps = {
  syncing: boolean
  onSync: () => void
}

function PrivateProfileNotice({ syncing, onSync }: PrivateProfileNoticeProps) {
  return (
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
          <strong>Sync now</strong>.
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
  )
}

export default PrivateProfileNotice
