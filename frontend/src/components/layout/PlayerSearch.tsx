import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react'
import { searchPlayers } from '../../services/playerApi'
import type { PlayerSearchResult } from '../../types/player'

const STEAM64_BASE = 76561197960265728n

type PlayerSearchProps = {
  accountId: string
  loading: boolean
  onAccountIdChange: (value: string) => void
  onSelectAccount: (accountId: string, label?: string) => void
}

function normalizeNumericAccountId(raw: string): string | null {
  const trimmed = raw.trim()
  if (!/^\d+$/.test(trimmed)) return null

  try {
    const parsed = BigInt(trimmed)
    if (parsed <= 0n) return null
    if (parsed > STEAM64_BASE) {
      const converted = parsed - STEAM64_BASE
      return converted > 0n ? converted.toString() : null
    }
    return trimmed
  } catch {
    return null
  }
}

function formatLastMatch(iso: string | null): string {
  if (!iso) return 'No recent match'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'Active on OpenDota'

  const diffDays = Math.floor((Date.now() - date.getTime()) / 86_400_000)
  if (diffDays <= 0) return 'Played today'
  if (diffDays === 1) return '1d ago'
  if (diffDays < 30) return `${diffDays}d ago`

  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date)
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

function PlayerSearch({
  accountId,
  loading,
  onAccountIdChange,
  onSelectAccount,
}: PlayerSearchProps) {
  const [results, setResults] = useState<PlayerSearchResult[]>([])
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState<string | null>(null)
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const [failedAvatars, setFailedAvatars] = useState<Record<number, boolean>>(
    {},
  )
  const [searchNonce, setSearchNonce] = useState(0)
  const containerRef = useRef<HTMLFormElement | null>(null)

  const trimmed = accountId.trim()
  const isNameQuery = trimmed.length >= 2 && !/^\d+$/.test(trimmed)

  useEffect(() => {
    if (!dropdownOpen) return

    function handleOutsideClick(event: MouseEvent) {
      if (
        containerRef.current &&
        event.target instanceof Node &&
        !containerRef.current.contains(event.target)
      ) {
        setDropdownOpen(false)
      }
    }

    document.addEventListener('mousedown', handleOutsideClick)
    return () => document.removeEventListener('mousedown', handleOutsideClick)
  }, [dropdownOpen])

  useEffect(() => {
    if (!isNameQuery) {
      return
    }

    const controller = new AbortController()
    const timer = window.setTimeout(async () => {
      setSearching(true)
      setSearchError(null)
      setDropdownOpen(true)

      try {
        const data = await searchPlayers({
          query: trimmed,
          limit: 8,
          signal: controller.signal,
        })
        setResults(data.results)
        setActiveIndex(0)
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return
        }
        setResults([])
        setSearchError(
          err instanceof Error
            ? err.message
            : 'Could not search OpenDota players.',
        )
      } finally {
        if (!controller.signal.aborted) {
          setSearching(false)
        }
      }
    }, 260)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [trimmed, isNameQuery, searchNonce])

  function pickResult(player: PlayerSearchResult) {
    const idStr = String(player.account_id)
    setDropdownOpen(false)
    setSearchError(null)
    onAccountIdChange(idStr)
    onSelectAccount(idStr, player.persona_name)
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const numericId = normalizeNumericAccountId(accountId)
    if (numericId) {
      setDropdownOpen(false)
      setSearchError(null)
      onAccountIdChange(numericId)
      onSelectAccount(numericId)
      return
    }

    if (trimmed.length < 2) {
      setSearchError('Enter a Dota 2 Friend ID or at least 2 letters of a name.')
      setDropdownOpen(true)
      return
    }

    if (dropdownOpen && results[activeIndex]) {
      pickResult(results[activeIndex])
      return
    }

    setDropdownOpen(true)
    setSearchNonce((n) => n + 1)
  }

  function handleInputChange(nextValue: string) {
    onAccountIdChange(nextValue)
    const nextTrimmed = nextValue.trim()
    const nextIsName = nextTrimmed.length >= 2 && !/^\d+$/.test(nextTrimmed)
    if (!nextIsName) {
      setResults([])
      setSearching(false)
      setSearchError(null)
      setDropdownOpen(false)
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (!dropdownOpen) return

    if (event.key === 'ArrowDown' && results.length > 0) {
      event.preventDefault()
      setActiveIndex((idx) => (idx + 1) % results.length)
    } else if (event.key === 'ArrowUp' && results.length > 0) {
      event.preventDefault()
      setActiveIndex((idx) => (idx - 1 + results.length) % results.length)
    } else if (event.key === 'Escape') {
      setDropdownOpen(false)
    }
  }

  const activeDescendant =
    dropdownOpen && results[activeIndex]
      ? `player-search-option-${results[activeIndex].account_id}`
      : undefined

  return (
    <form
      ref={containerRef}
      className="player-search"
      onSubmit={handleSubmit}
      role="search"
      autoComplete="off"
    >
      <label htmlFor="account-id" className="sr-only">
        Search Dota 2 player name or account ID
      </label>

      <div className="search-control">
        <input
          id="account-id"
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={dropdownOpen}
          aria-controls="player-search-listbox"
          aria-activedescendant={activeDescendant}
          value={accountId}
          onChange={(event) => handleInputChange(event.target.value)}
          onFocus={() => {
            if (isNameQuery && (results.length > 0 || searchError)) {
              setDropdownOpen(true)
            }
          }}
          onKeyDown={handleKeyDown}
          placeholder="Search name or Friend ID"
          required
        />

        <button type="submit" disabled={loading || searching}>
          {loading ? 'Loading…' : searching ? 'Searching…' : 'Search'}
        </button>
      </div>

      {dropdownOpen && (
        <div className="search-dropdown">
          <div className="search-dropdown-header">
            <span>
              {searching
                ? `Searching "${trimmed}"…`
                : searchError
                  ? 'Search unavailable'
                  : `${results.length} matching ${results.length === 1 ? 'player' : 'players'}`}
            </span>
            {results.length > 0 && (
              <span className="search-kbd-hint mono-num" aria-hidden="true">
                <svg
                  width="10"
                  height="10"
                  viewBox="0 0 12 12"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M6 9.5V2.5M3.5 5L6 2.5L8.5 5" />
                </svg>
                <svg
                  width="10"
                  height="10"
                  viewBox="0 0 12 12"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M6 2.5V9.5M3.5 7L6 9.5L8.5 7" />
                </svg>
                <span>Enter</span>
              </span>
            )}
          </div>

          {searching ? null : searchError ? (
            <div className="search-dropdown-status tone-loss" role="alert">
              {searchError}
            </div>
          ) : results.length === 0 ? (
            <div className="search-dropdown-status">
              No matching profiles. Try a numeric Friend ID.
            </div>
          ) : (
            <ul
              id="player-search-listbox"
              className="search-results-list"
              role="listbox"
              aria-label="Matching Dota 2 players"
            >
              {results.map((player, index) => {
                const isActive = index === activeIndex
                const showImg =
                  player.avatar_url !== null && !failedAvatars[player.account_id]

                return (
                  <li
                    key={player.account_id}
                    id={`player-search-option-${player.account_id}`}
                    role="option"
                    aria-selected={isActive}
                  >
                    <button
                      type="button"
                      className={`search-result-btn${isActive ? ' active' : ''}`}
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={() => pickResult(player)}
                    >
                      <span className="search-result-avatar">
                        {showImg && player.avatar_url ? (
                          <img
                            src={player.avatar_url}
                            alt=""
                            width={32}
                            height={32}
                            onError={() =>
                              setFailedAvatars((prev) => ({
                                ...prev,
                                [player.account_id]: true,
                              }))
                            }
                          />
                        ) : (
                          <span>{getInitials(player.persona_name)}</span>
                        )}
                      </span>

                      <span className="search-result-body">
                        <span className="search-result-name">
                          {player.persona_name}
                        </span>
                        <span className="search-result-meta mono-num">
                          <span>#{player.account_id}</span>
                          <span>{formatLastMatch(player.last_match_time)}</span>
                        </span>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      )}
    </form>
  )
}

export default PlayerSearch
