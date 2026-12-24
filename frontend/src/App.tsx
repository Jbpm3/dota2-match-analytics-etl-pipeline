import { useEffect, useState, type FormEvent } from 'react'
import Overview from './pages/Overview'
import {
  fetchPlayerHeroes,
  fetchPlayerInsights,
  fetchPlayerSummary,
  fetchPlayerTrends,
  syncPlayerAccount,
} from './services/playerApi'
import type {
  HeroStat,
  InsightItem,
  PlayerSummary,
  QueueMode,
  SavedAccount,
  TrendFilter,
  TrendPoint,
} from './types/player'
import './App.css'

const DEFAULT_ACCOUNT_ID = '909467283'
const STORAGE_KEY = 'roshan_saved_accounts_v1'
const MAX_SAVED_ACCOUNTS = 8

function isSavedAccount(value: unknown): value is SavedAccount {
  return (
    typeof value === 'object' &&
    value !== null &&
    'accountId' in value &&
    typeof value.accountId === 'string' &&
    /^\d+$/.test(value.accountId) &&
    'label' in value &&
    typeof value.label === 'string' &&
    'pinned' in value &&
    typeof value.pinned === 'boolean'
  )
}

function isQueueMode(value: string | null): value is QueueMode {
  return (
    value === 'all' ||
    value === 'ranked' ||
    value === 'unranked' ||
    value === 'turbo'
  )
}

function loadSavedAccounts(): SavedAccount[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed: unknown = JSON.parse(raw)
      if (Array.isArray(parsed)) {
        const valid = parsed.filter(isSavedAccount)
        if (valid.length > 0) {
          return valid.slice(0, MAX_SAVED_ACCOUNTS)
        }
      }
    }
  } catch {
    // Ignore storage read failures in restricted contexts.
  }

  return [
    {
      accountId: DEFAULT_ACCOUNT_ID,
      label: `Account ${DEFAULT_ACCOUNT_ID.slice(-4)}`,
      pinned: true,
    },
  ]
}

function readInitialUrlState(fallbackAccountId: string): {
  accountId: string
  mode: QueueMode
  trendFilter: TrendFilter
} {
  const params = new URLSearchParams(window.location.search)
  const rawAccount = params.get('account')
  const accountId =
    rawAccount && /^\d+$/.test(rawAccount) ? rawAccount : fallbackAccountId

  const rawMode = params.get('mode')
  const mode: QueueMode = isQueueMode(rawMode) ? rawMode : 'all'

  const start = params.get('start')
  const end = params.get('end')
  if (
    start &&
    end &&
    /^\d{4}-\d{2}-\d{2}$/.test(start) &&
    /^\d{4}-\d{2}-\d{2}$/.test(end) &&
    start <= end
  ) {
    return {
      accountId,
      mode,
      trendFilter: {
        kind: 'custom_dates',
        startDate: start,
        endDate: end,
        label: `${start} – ${end}`,
      },
    }
  }

  const rawDays = Number(params.get('days'))
  if (rawDays === 7 || rawDays === 14 || rawDays === 30 || rawDays === 90) {
    return { accountId, mode, trendFilter: { kind: 'preset', days: rawDays } }
  }
  if (Number.isInteger(rawDays) && rawDays >= 1 && rawDays <= 365) {
    return {
      accountId,
      mode,
      trendFilter: {
        kind: 'custom_days',
        days: rawDays,
        label: `last ${rawDays}d`,
      },
    }
  }

  return { accountId, mode, trendFilter: { kind: 'preset', days: 90 } }
}

function persistSavedAccounts(accounts: SavedAccount[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(accounts))
  } catch {
    // Ignore storage quota or private mode errors.
  }
}

function App() {
  const [savedAccounts, setSavedAccounts] =
    useState<SavedAccount[]>(loadSavedAccounts)
  const [initialState] = useState(() =>
    readInitialUrlState(savedAccounts[0]?.accountId ?? DEFAULT_ACCOUNT_ID),
  )

  const [accountId, setAccountId] = useState(initialState.accountId)
  const [searchedId, setSearchedId] = useState(initialState.accountId)
  const [mode, setMode] = useState<QueueMode>(initialState.mode)
  const [trendFilter, setTrendFilter] = useState<TrendFilter>(
    initialState.trendFilter,
  )
  const [refreshTick, setRefreshTick] = useState(0)
  const [trendsRetryTick, setTrendsRetryTick] = useState(0)

  const [player, setPlayer] = useState<PlayerSummary | null>(null)
  const [heroes, setHeroes] = useState<HeroStat[]>([])
  const [insights, setInsights] = useState<InsightItem[]>([])
  const [trends, setTrends] = useState<TrendPoint[]>([])
  const [trendGranularity, setTrendGranularity] = useState<'day' | 'week'>(
    'week',
  )

  const [loading, setLoading] = useState(true)
  const [trendsLoading, setTrendsLoading] = useState(true)
  const [trendsError, setTrendsError] = useState<string | null>(null)
  const [syncing, setSyncing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [syncNotice, setSyncNotice] = useState<string | null>(null)
  const [removedAccount, setRemovedAccount] = useState<SavedAccount | null>(
    null,
  )

  useEffect(() => {
    persistSavedAccounts(savedAccounts)
  }, [savedAccounts])

  useEffect(() => {
    const params = new URLSearchParams()
    params.set('account', searchedId)
    if (mode !== 'all') {
      params.set('mode', mode)
    }
    if (trendFilter.kind === 'custom_dates') {
      params.set('start', trendFilter.startDate)
      params.set('end', trendFilter.endDate)
    } else if (trendFilter.days !== 90) {
      params.set('days', String(trendFilter.days))
    }

    const nextUrl = `${window.location.pathname}?${params.toString()}`
    window.history.replaceState(null, '', nextUrl)
  }, [searchedId, mode, trendFilter])

  useEffect(() => {
    const controller = new AbortController()

    async function loadCoreOverview() {
      setLoading(true)
      setError(null)

      try {
        const [summaryData, heroesData, insightsData] = await Promise.all([
          fetchPlayerSummary({
            accountId: searchedId,
            mode,
            signal: controller.signal,
          }),
          fetchPlayerHeroes({
            accountId: searchedId,
            days: 7,
            minMatches: 3,
            limit: 6,
            mode,
            signal: controller.signal,
          }),
          fetchPlayerInsights({
            accountId: searchedId,
            days: 90,
            mode,
            signal: controller.signal,
          }),
        ])

        setPlayer(summaryData)
        setHeroes(heroesData.heroes)
        setInsights(insightsData.insights)

        const resolvedLabel =
          summaryData.profile?.persona_name?.trim() ||
          `Account ${searchedId.slice(-4)}`

        setSavedAccounts((prev) => {
          const existing = prev.find((item) => item.accountId === searchedId)
          if (existing) {
            if (existing.label === resolvedLabel) return prev
            return prev.map((item) =>
              item.accountId === searchedId
                ? { ...item, label: resolvedLabel }
                : item,
            )
          }
          return [
            { accountId: searchedId, label: resolvedLabel, pinned: false },
            ...prev,
          ].slice(0, MAX_SAVED_ACCOUNTS)
        })
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return
        }
        setPlayer(null)
        setHeroes([])
        setInsights([])
        setError(
          err instanceof Error
            ? err.message
            : `Could not reach the analytics API for account ${searchedId}. Check that the server is running and retry.`,
        )
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      }
    }

    void loadCoreOverview()
    return () => controller.abort()
  }, [searchedId, mode, refreshTick])

  useEffect(() => {
    const controller = new AbortController()

    async function loadTrends() {
      setTrendsLoading(true)
      setTrendsError(null)
      try {
        const data = await fetchPlayerTrends({
          accountId: searchedId,
          filter: trendFilter,
          mode,
          signal: controller.signal,
        })
        setTrends(data.points)
        setTrendGranularity(data.granularity)
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return
        }
        setTrends([])
        setTrendsError(
          err instanceof Error
            ? err.message
            : `Failed to fetch win rate trends for account ${searchedId}.`,
        )
      } finally {
        if (!controller.signal.aborted) {
          setTrendsLoading(false)
        }
      }
    }

    void loadTrends()
    return () => controller.abort()
  }, [searchedId, mode, trendFilter, refreshTick, trendsRetryTick])

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const normalizedId = accountId.trim()
    if (!/^\d+$/.test(normalizedId)) {
      setError('Enter a valid numeric Dota 2 account ID.')
      return
    }

    setSyncNotice(null)
    setRemovedAccount(null)
    setAccountId(normalizedId)
    setSearchedId(normalizedId)
  }

  function handleSelectSavedAccount(nextId: string) {
    setSyncNotice(null)
    setRemovedAccount(null)
    setAccountId(nextId)
    setSearchedId(nextId)
  }

  function handleTogglePinAccount(targetId: string) {
    setSavedAccounts((prev) =>
      prev.map((item) =>
        item.accountId === targetId ? { ...item, pinned: !item.pinned } : item,
      ),
    )
  }

  function handleRemoveSavedAccount(targetId: string) {
    const target = savedAccounts.find((item) => item.accountId === targetId)
    if (!target) return

    setRemovedAccount(target)
    setSavedAccounts((prev) => {
      const next = prev.filter((item) => item.accountId !== targetId)
      if (targetId === searchedId && next[0]) {
        setAccountId(next[0].accountId)
        setSearchedId(next[0].accountId)
      }
      return next
    })
  }

  function handleUndoRemoveAccount() {
    if (!removedAccount) return
    const restored = removedAccount
    setRemovedAccount(null)
    setSavedAccounts((prev) => {
      if (prev.some((item) => item.accountId === restored.accountId)) {
        return prev
      }
      return [restored, ...prev].slice(0, MAX_SAVED_ACCOUNTS)
    })
  }

  async function handleSync() {
    if (syncing) return
    setSyncing(true)
    setSyncNotice(null)
    setError(null)

    try {
      const result = await syncPlayerAccount({
        accountId: searchedId,
        days: 90,
      })
      const addedText =
        result.inserted_matches > 0
          ? `${result.inserted_matches} new ${result.inserted_matches === 1 ? 'match' : 'matches'} added`
          : 'Already up to date'
      setSyncNotice(`${addedText} (${result.stored_matches} matches stored).`)
      setRefreshTick((tick) => tick + 1)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to sync player matches from OpenDota.',
      )
    } finally {
      setSyncing(false)
    }
  }

  return (
    <Overview
      player={player}
      trends={trends}
      trendGranularity={trendGranularity}
      trendFilter={trendFilter}
      trendsLoading={trendsLoading}
      trendsError={trendsError}
      heroes={heroes}
      insights={insights}
      accountId={accountId}
      activeAccountId={searchedId}
      savedAccounts={savedAccounts}
      removedAccount={removedAccount}
      mode={mode}
      loading={loading}
      syncing={syncing}
      error={error}
      syncNotice={syncNotice}
      onAccountIdChange={setAccountId}
      onSearch={handleSearch}
      onSelectSavedAccount={handleSelectSavedAccount}
      onTogglePinAccount={handleTogglePinAccount}
      onRemoveSavedAccount={handleRemoveSavedAccount}
      onUndoRemoveAccount={handleUndoRemoveAccount}
      onModeChange={setMode}
      onTrendFilterChange={setTrendFilter}
      onRetryOverview={() => setRefreshTick((tick) => tick + 1)}
      onRetryTrends={() => setTrendsRetryTick((tick) => tick + 1)}
      onSync={handleSync}
    />
  )
}

export default App
