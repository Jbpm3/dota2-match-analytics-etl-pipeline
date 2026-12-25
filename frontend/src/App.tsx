import { useEffect, useState } from 'react'
import Navbar from './components/layout/Navbar'
import PlayerSearch from './components/layout/PlayerSearch'
import Heroes from './pages/Heroes'
import Overview from './pages/Overview'
import {
  fetchPlayerHeroes,
  fetchPlayerInsights,
  fetchPlayerSummary,
  fetchPlayerTrends,
  syncPlayerAccount,
} from './services/playerApi'
import type {
  AppTab,
  AttributeFilter,
  HeroSortMetric,
  HeroStat,
  HeroWindowFilter,
  InsightItem,
  PlayerSummary,
  QueueMode,
  SavedAccount,
  TrendFilter,
  TrendPoint,
} from './types/player'
import { isHeroSortMetric } from './utils/heroMeta'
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

function isAppTab(value: string | null): value is AppTab {
  return value === 'overview' || value === 'heroes'
}

function isAttributeFilter(value: string | null): value is AttributeFilter {
  return (
    value === 'all' ||
    value === 'str' ||
    value === 'agi' ||
    value === 'int' ||
    value === 'uni'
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
  tab: AppTab
  accountId: string
  mode: QueueMode
  trendFilter: TrendFilter
  poolSortBy: HeroSortMetric
  poolWindow: HeroWindowFilter
  attrFilter: AttributeFilter
  minGamesOnly: boolean
  heroSearch: string
} {
  const params = new URLSearchParams(window.location.search)
  const rawTab = params.get('tab')
  const tab: AppTab = isAppTab(rawTab) ? rawTab : 'overview'

  const rawAccount = params.get('account')
  const accountId =
    rawAccount && /^\d+$/.test(rawAccount) ? rawAccount : fallbackAccountId

  const rawMode = params.get('mode')
  const mode: QueueMode = isQueueMode(rawMode) ? rawMode : 'all'

  const rawPoolSort = params.get('pool_sort')
  const poolSortBy: HeroSortMetric = isHeroSortMetric(rawPoolSort)
    ? rawPoolSort
    : 'matches'

  const rawPoolDays = params.get('pool_days')
  let poolWindow: HeroWindowFilter = { kind: 'days', days: 90 }
  if (rawPoolDays === 'all') {
    poolWindow = { kind: 'all' }
  } else if (rawPoolDays) {
    const parsed = Number(rawPoolDays)
    if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 365) {
      poolWindow = { kind: 'days', days: parsed }
    }
  }

  const rawAttr = params.get('attr')
  const attrFilter: AttributeFilter = isAttributeFilter(rawAttr)
    ? rawAttr
    : 'all'

  const minGamesOnly = params.get('min3') === '1'
  const heroSearch = params.get('q') ?? ''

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
      tab,
      accountId,
      mode,
      poolSortBy,
      poolWindow,
      attrFilter,
      minGamesOnly,
      heroSearch,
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
    return {
      tab,
      accountId,
      mode,
      poolSortBy,
      poolWindow,
      attrFilter,
      minGamesOnly,
      heroSearch,
      trendFilter: { kind: 'preset', days: rawDays },
    }
  }
  if (Number.isInteger(rawDays) && rawDays >= 1 && rawDays <= 365) {
    return {
      tab,
      accountId,
      mode,
      poolSortBy,
      poolWindow,
      attrFilter,
      minGamesOnly,
      heroSearch,
      trendFilter: {
        kind: 'custom_days',
        days: rawDays,
        label: `last ${rawDays}d`,
      },
    }
  }

  return {
    tab,
    accountId,
    mode,
    poolSortBy,
    poolWindow,
    attrFilter,
    minGamesOnly,
    heroSearch,
    trendFilter: { kind: 'preset', days: 90 },
  }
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

  const [activeTab, setActiveTab] = useState<AppTab>(initialState.tab)
  const [accountId, setAccountId] = useState(initialState.accountId)
  const [searchedId, setSearchedId] = useState(initialState.accountId)
  const [mode, setMode] = useState<QueueMode>(initialState.mode)
  const [trendFilter, setTrendFilter] = useState<TrendFilter>(
    initialState.trendFilter,
  )

  // Overview top heroes state
  const [heroSortBy, setHeroSortBy] = useState<HeroSortMetric>('win_rate')
  const [heroWindow, setHeroWindow] = useState<HeroWindowFilter>({
    kind: 'days',
    days: 7,
  })

  // Dedicated Heroes tab state
  const [poolSortBy, setPoolSortBy] = useState<HeroSortMetric>(
    initialState.poolSortBy,
  )
  const [poolWindow, setPoolWindow] = useState<HeroWindowFilter>(
    initialState.poolWindow,
  )
  const [attrFilter, setAttrFilter] = useState<AttributeFilter>(
    initialState.attrFilter,
  )
  const [minGamesOnly, setMinGamesOnly] = useState<boolean>(
    initialState.minGamesOnly,
  )
  const [heroSearch, setHeroSearch] = useState<string>(initialState.heroSearch)

  const [refreshTick, setRefreshTick] = useState(0)
  const [trendsRetryTick, setTrendsRetryTick] = useState(0)
  const [heroesRetryTick, setHeroesRetryTick] = useState(0)
  const [poolRetryTick, setPoolRetryTick] = useState(0)

  const [player, setPlayer] = useState<PlayerSummary | null>(null)
  const [heroes, setHeroes] = useState<HeroStat[]>([])
  const [poolHeroes, setPoolHeroes] = useState<HeroStat[]>([])
  const [insights, setInsights] = useState<InsightItem[]>([])
  const [trends, setTrends] = useState<TrendPoint[]>([])
  const [trendGranularity, setTrendGranularity] = useState<'day' | 'week'>(
    'week',
  )

  const [loading, setLoading] = useState(true)
  const [trendsLoading, setTrendsLoading] = useState(true)
  const [trendsError, setTrendsError] = useState<string | null>(null)
  const [heroesLoading, setHeroesLoading] = useState(true)
  const [heroesError, setHeroesError] = useState<string | null>(null)
  const [poolLoading, setPoolLoading] = useState(true)
  const [poolError, setPoolError] = useState<string | null>(null)
  const [syncing, setSyncing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [syncNotice, setSyncNotice] = useState<string | null>(null)
  const [syncError, setSyncError] = useState<string | null>(null)
  const [removedAccount, setRemovedAccount] = useState<SavedAccount | null>(
    null,
  )

  useEffect(() => {
    persistSavedAccounts(savedAccounts)
  }, [savedAccounts])

  useEffect(() => {
    const params = new URLSearchParams()
    if (activeTab !== 'overview') {
      params.set('tab', activeTab)
    }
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
    if (activeTab === 'heroes') {
      if (poolSortBy !== 'matches') {
        params.set('pool_sort', poolSortBy)
      }
      if (poolWindow.kind === 'all') {
        params.set('pool_days', 'all')
      } else if (poolWindow.days !== 90) {
        params.set('pool_days', String(poolWindow.days))
      }
      if (attrFilter !== 'all') {
        params.set('attr', attrFilter)
      }
      if (minGamesOnly) {
        params.set('min3', '1')
      }
      if (heroSearch.trim()) {
        params.set('q', heroSearch.trim())
      }
    }

    const nextUrl = `${window.location.pathname}?${params.toString()}`
    window.history.replaceState(null, '', nextUrl)
  }, [
    activeTab,
    searchedId,
    mode,
    trendFilter,
    poolSortBy,
    poolWindow,
    attrFilter,
    minGamesOnly,
    heroSearch,
  ])

  useEffect(() => {
    const controller = new AbortController()

    async function loadSummary() {
      setLoading(true)
      setError(null)

      try {
        const summaryData = await fetchPlayerSummary({
          accountId: searchedId,
          mode,
          signal: controller.signal,
        })

        setPlayer(summaryData)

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

    void loadSummary()
    return () => controller.abort()
  }, [searchedId, mode, refreshTick])

  useEffect(() => {
    if (activeTab !== 'overview') return
    const controller = new AbortController()

    async function loadInsights() {
      try {
        const insightsData = await fetchPlayerInsights({
          accountId: searchedId,
          days: 90,
          mode,
          signal: controller.signal,
        })
        setInsights(insightsData.insights)
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return
        }
        setInsights([])
      }
    }

    void loadInsights()
    return () => controller.abort()
  }, [activeTab, searchedId, mode, refreshTick])

  useEffect(() => {
    if (activeTab !== 'overview') return
    const controller = new AbortController()

    async function loadHeroes() {
      setHeroesLoading(true)
      setHeroesError(null)
      try {
        const data = await fetchPlayerHeroes({
          accountId: searchedId,
          window: heroWindow,
          sortBy: heroSortBy,
          minMatches: 3,
          limit: 8,
          mode,
          signal: controller.signal,
        })
        setHeroes(data.heroes)
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return
        }
        setHeroes([])
        setHeroesError(
          err instanceof Error
            ? err.message
            : `Failed to fetch hero performance for account ${searchedId}.`,
        )
      } finally {
        if (!controller.signal.aborted) {
          setHeroesLoading(false)
        }
      }
    }

    void loadHeroes()
    return () => controller.abort()
  }, [
    activeTab,
    searchedId,
    mode,
    heroWindow,
    heroSortBy,
    refreshTick,
    heroesRetryTick,
  ])

  useEffect(() => {
    if (activeTab !== 'heroes') return
    const controller = new AbortController()

    async function loadHeroPool() {
      setPoolLoading(true)
      setPoolError(null)
      try {
        const data = await fetchPlayerHeroes({
          accountId: searchedId,
          window: poolWindow,
          sortBy: poolSortBy,
          minMatches: 3,
          limit: 200,
          mode,
          signal: controller.signal,
        })
        setPoolHeroes(data.heroes)
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return
        }
        setPoolHeroes([])
        setPoolError(
          err instanceof Error
            ? err.message
            : `Failed to fetch hero pool for account ${searchedId}.`,
        )
      } finally {
        if (!controller.signal.aborted) {
          setPoolLoading(false)
        }
      }
    }

    void loadHeroPool()
    return () => controller.abort()
  }, [
    activeTab,
    searchedId,
    mode,
    poolWindow,
    poolSortBy,
    refreshTick,
    poolRetryTick,
  ])

  useEffect(() => {
    if (activeTab !== 'overview') return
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
  }, [activeTab, searchedId, mode, trendFilter, refreshTick, trendsRetryTick])

  function handleSelectAccount(nextId: string, label?: string) {
    const normalizedId = nextId.trim()
    if (!/^\d+$/.test(normalizedId)) {
      setError(
        'Enter a valid numeric Dota 2 Friend ID or pick a player from search.',
      )
      return
    }

    setError(null)
    setSyncNotice(null)
    setSyncError(null)
    setRemovedAccount(null)
    setAccountId(normalizedId)
    setSearchedId(normalizedId)

    if (label && label.trim()) {
      const cleanLabel = label.trim()
      setSavedAccounts((prev) => {
        if (prev.some((item) => item.accountId === normalizedId)) {
          return prev
        }
        return [
          { accountId: normalizedId, label: cleanLabel, pinned: false },
          ...prev,
        ].slice(0, MAX_SAVED_ACCOUNTS)
      })
    }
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
        setSyncNotice(null)
        setSyncError(null)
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
    setSyncError(null)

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
      setSyncError(
        err instanceof Error
          ? err.message
          : 'Failed to sync player matches from OpenDota.',
      )
    } finally {
      setSyncing(false)
    }
  }

  return (
    <main className="app-shell" id={activeTab}>
      <header className="topbar">
        <Navbar activeTab={activeTab} onTabChange={setActiveTab} />
        <PlayerSearch
          accountId={accountId}
          loading={loading}
          onAccountIdChange={setAccountId}
          onSelectAccount={handleSelectAccount}
        />
      </header>

      {error ? (
        <section className="surface-flat feedback-card error-card" role="alert">
          <div className="feedback-body">
            <h2>Unable to load player data</h2>
            <p>{error}</p>
            <span>
              Check that the account ID is public on OpenDota, PostgreSQL is
              running, and the FastAPI server is reachable.
            </span>
          </div>
          <button
            type="button"
            className="retry-btn"
            onClick={() => setRefreshTick((tick) => tick + 1)}
          >
            Retry
          </button>
        </section>
      ) : loading ? (
        activeTab === 'heroes' ? (
          <div className="overview-stack" aria-live="polite">
            <div className="heroes-loading-skeleton" aria-hidden="true">
              {[1, 2, 3, 4, 5, 6].map((row) => (
                <span
                  key={row}
                  className="skeleton-line"
                  style={{ width: '100%', height: 34, marginTop: 0 }}
                />
              ))}
            </div>
          </div>
        ) : (
          <div className="overview-stack" aria-live="polite">
            <div className="player-banner-skeleton" aria-hidden="true">
              <span className="skeleton-avatar" />
              <div className="skeleton-banner-lines">
                <span className="skeleton-value" />
                <span className="skeleton-line" />
              </div>
            </div>
            <div className="chart-skeleton" aria-hidden="true" />
          </div>
        )
      ) : player ? (
        activeTab === 'heroes' ? (
          <Heroes
            player={player}
            heroes={poolHeroes}
            mode={mode}
            sortBy={poolSortBy}
            windowFilter={poolWindow}
            attrFilter={attrFilter}
            minGamesOnly={minGamesOnly}
            heroSearch={heroSearch}
            loading={poolLoading}
            error={poolError}
            onModeChange={setMode}
            onSortChange={setPoolSortBy}
            onWindowChange={setPoolWindow}
            onAttrFilterChange={setAttrFilter}
            onMinGamesOnlyChange={setMinGamesOnly}
            onHeroSearchChange={setHeroSearch}
            onRetry={() => setPoolRetryTick((tick) => tick + 1)}
          />
        ) : (
          <Overview
            player={player}
            trends={trends}
            trendGranularity={trendGranularity}
            trendFilter={trendFilter}
            trendsLoading={trendsLoading}
            trendsError={trendsError}
            heroes={heroes}
            heroSortBy={heroSortBy}
            heroWindow={heroWindow}
            heroesLoading={heroesLoading}
            heroesError={heroesError}
            insights={insights}
            activeAccountId={searchedId}
            savedAccounts={savedAccounts}
            removedAccount={removedAccount}
            mode={mode}
            syncing={syncing}
            syncNotice={syncNotice}
            syncError={syncError}
            onSelectAccount={handleSelectAccount}
            onTogglePinAccount={handleTogglePinAccount}
            onRemoveSavedAccount={handleRemoveSavedAccount}
            onUndoRemoveAccount={handleUndoRemoveAccount}
            onModeChange={setMode}
            onTrendFilterChange={setTrendFilter}
            onHeroSortChange={setHeroSortBy}
            onHeroWindowChange={setHeroWindow}
            onRetryTrends={() => setTrendsRetryTick((tick) => tick + 1)}
            onRetryHeroes={() => setHeroesRetryTick((tick) => tick + 1)}
            onSync={handleSync}
            onDismissSyncError={() => setSyncError(null)}
          />
        )
      ) : null}

      <footer className="dashboard-footer" />
    </main>
  )
}

export default App
