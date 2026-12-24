import { useState } from 'react'
import type { PlayerSummary } from '../../types/player'
import RankMedalPopover from './RankMedalPopover'

type PlayerHeaderProps = {
  player: PlayerSummary
  syncing: boolean
  onSync: () => void
}

function formatDateTime(isoString: string | null): string {
  if (!isoString) return 'No matches'
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return 'Unknown'

  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date)
}

function formatRelativeTime(isoString: string | null): string {
  if (!isoString) return 'Not synced'
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return 'Synced recently'

  const diffSeconds = Math.max(
    0,
    Math.floor((Date.now() - date.getTime()) / 1000),
  )
  if (diffSeconds < 60) return 'Synced just now'
  const diffMinutes = Math.floor(diffSeconds / 60)
  if (diffMinutes < 60) return `Synced ${diffMinutes}m ago`
  const diffHours = Math.floor(diffMinutes / 60)
  if (diffHours < 24) return `Synced ${diffHours}h ago`
  const diffDays = Math.floor(diffHours / 24)
  return `Synced ${diffDays}d ago`
}

function formatDuration(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds <= 0) {
    return '—'
  }
  const mins = Math.floor(seconds / 60)
  const secs = Math.floor(seconds % 60)
  return `${mins}:${String(secs).padStart(2, '0')}`
}

function getInitials(name: string): string {
  const cleaned = name.trim()
  if (!cleaned) return 'D2'
  const words = cleaned.split(/\s+/)
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase()
  }
  return cleaned.slice(0, 2).toUpperCase()
}

function PlayerHeader({ player, syncing, onSync }: PlayerHeaderProps) {
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null)
  const displayName =
    player.profile?.persona_name?.trim() || `Account #${player.account_id}`
  const avatarUrl = player.profile?.avatar_url ?? null
  const showAvatar = avatarUrl !== null && failedAvatarUrl !== avatarUrl

  const recentLosses = Math.max(0, player.total_matches - player.recent_wins)
  const hasRecent = player.total_matches > 0
  const recentWinTone = !hasRecent
    ? ''
    : player.win_rate >= 50
      ? 'tone-win'
      : 'tone-loss'

  return (
    <section className="player-banner" aria-label="Player profile">
      <div className="player-identity">
        <div className="player-avatar">
          {showAvatar ? (
            <img
              src={avatarUrl}
              alt={`${displayName} Steam avatar`}
              width={56}
              height={56}
              onError={() => setFailedAvatarUrl(avatarUrl)}
            />
          ) : (
            <span>{getInitials(displayName)}</span>
          )}
        </div>

        <div className="player-identity-body">
          <div className="player-name-row">
            {player.profile?.profile_url ? (
              <a
                href={player.profile.profile_url}
                target="_blank"
                rel="noreferrer"
                className="player-name-link"
              >
                <h1>{displayName}</h1>
              </a>
            ) : (
              <h1>{displayName}</h1>
            )}
            <span className="player-id-inline mono-num">
              #{player.account_id}
            </span>
          </div>

          <div className="player-meta-row">
            <span>
              {syncing ? 'Syncing…' : formatRelativeTime(player.last_synced_at)}
            </span>
            <span className="mono-num">{player.stored_matches} matches</span>
            <button
              type="button"
              className="sync-inline-btn"
              disabled={syncing}
              onClick={onSync}
            >
              {syncing ? 'Syncing…' : 'Sync now'}
            </button>
          </div>
        </div>
      </div>

      <div className="player-banner-right">
        <div className="header-metrics" aria-label="Recent player metrics">
          <dl className="header-metric">
            <dd className="mono-num">
              {formatDateTime(player.last_match_played_at)}
            </dd>
            <dt>Last Match</dt>
          </dl>

          <dl className="header-metric">
            <dd className="mono-num">
              {hasRecent ? (
                <>
                  <span className="tone-win">{player.recent_wins}</span>
                  <span className="record-sep">-</span>
                  <span className="tone-loss">{recentLosses}</span>
                </>
              ) : (
                '—'
              )}
            </dd>
            <dt>Last 20</dt>
          </dl>

          <dl className="header-metric">
            <dd className={`header-metric-wr ${recentWinTone}`}>
              {hasRecent ? `${player.win_rate.toFixed(1)}%` : '—'}
            </dd>
            <dt>Win Rate</dt>
          </dl>

          <dl className="header-metric">
            <dd className="mono-num">
              {formatDuration(player.avg_duration_seconds)}
            </dd>
            <dt>Avg Duration</dt>
          </dl>
        </div>

        <RankMedalPopover profile={player.profile} />
      </div>
    </section>
  )
}

export default PlayerHeader
