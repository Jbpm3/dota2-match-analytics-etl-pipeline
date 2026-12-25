import { useEffect, useState } from 'react'
import Navbar from './components/layout/Navbar'
import PlayerSearch from './components/layout/PlayerSearch'
import Heroes from './pages/Heroes'
import Insights from './pages/Insights'
import Landing from './pages/Landing'
import Matches from './pages/Matches'
import Overview from './pages/Overview'
import {
  fetchPlayerHeroes,
  fetchPlayerInsights,
  fetchPlayerInsightsBreakdown,
  fetchPlayerMatches,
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
  InsightsBreakdownResponse,
  InsightsTzMode,
  MatchItem,
  MatchPartyFilter,
  MatchResultFilter,
  MatchSideFilter,
  MatchSortMetric,
  PlayerSummary,
  QueueMode,
  SavedAccount,
  SortDirection,
  TrendFilter,
  TrendPoint,
} from './types/player'
import {
  buildUrlSearchParams,
  normalizeAccountIdParam,
  readInitialUrlState,
} from './utils/urlState'
import './App.css'

const STORAGE_KEY = 'roshan_saved_accounts_v1'
const MAX_SAVED_ACCOUNTS = 8
const MATCHES_PAGE_LIMIT = 25

function formatUrlFromParams(params: URLSearchParams): string {
  const query = params.toString()
  return query ? `${window.location.pathname}?${query}` : window.location.pathname
}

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

function loadSavedAccounts(): SavedAccount[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed: unknown = JSON.parse(raw)
      if (Array.isArray(parsed)) {
        return parsed.filter(isSavedAccount).slice(0, MAX_SAVED_ACCOUNTS)
      }
    }
  } catch {
    // Ignore storage read failures in restricted contexts.
  }

  return []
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
  const [initialState] = useState(() => readInitialUrlState())

  const [activeTab, setActiveTab] = useState<AppTab>(initialState.tab)
  const [accountId, setAccountId] = useState(initialState.accountId ?? '')
  const [searchedId, setSearchedId] = useState<string | null>(
    initialState.accountId,
  )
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

  // Dedicated Matches tab state
  const [matchResult, setMatchResult] = useState<MatchResultFilter>(
    initialState.matchResult,
  )
  const [matchSide, setMatchSide] = useState<MatchSideFilter>(
    initialState.matchSide,
  )
  const [matchParty, setMatchParty] = useState<MatchPartyFilter>(
    initialState.matchParty,
  )
  const [matchHeroId, setMatchHeroId] = useState<number | null>(
    initialState.matchHeroId,
  )
  const [matchWindow, setMatchWindow] = useState<HeroWindowFilter>(
    initialState.matchWindow,
  )
  const [matchSortBy, setMatchSortBy] = useState<MatchSortMetric>(
    initialState.matchSortBy,
  )
  const [matchSortDir, setMatchSortDir] = useState<SortDirection>(
    initialState.matchSortDir,
  )
  const [matchOffset, setMatchOffset] = useState<number>(
    initialState.matchOffset,
  )

  // Dedicated Insights tab state
  const [insightsWindow, setInsightsWindow] = useState<HeroWindowFilter>(
    initialState.insightsWindow,
  )
  const [insightsTzMode, setInsightsTzMode] = useState<InsightsTzMode>(
    initialState.insightsTzMode,
  )
  const [localTz] = useState<string>(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
    } catch {
      return 'UTC'
    }
  })

  const [refreshTick, setRefreshTick] = useState(0)
  const [trendsRetryTick, setTrendsRetryTick] = useState(0)
  const [heroesRetryTick, setHeroesRetryTick] = useState(0)
  const [insightsRetryTick, setInsightsRetryTick] = useState(0)
  const [insightsBreakdownRetryTick, setInsightsBreakdownRetryTick] =
    useState(0)
  const [poolRetryTick, setPoolRetryTick] = useState(0)
  const [matchesRetryTick, setMatchesRetryTick] = useState(0)

  const [player, setPlayer] = useState<PlayerSummary | null>(null)
  const [heroes, setHeroes] = useState<HeroStat[]>([])
  const [poolHeroes, setPoolHeroes] = useState<HeroStat[]>([])
  const [matchHeroOptions, setMatchHeroOptions] = useState<HeroStat[]>([])
  const [matches, setMatches] = useState<MatchItem[]>([])
  const [matchesTotal, setMatchesTotal] = useState(0)
  const [insights, setInsights] = useState<InsightItem[]>([])
  const [insightsBreakdown, setInsightsBreakdown] =
    useState<InsightsBreakdownResponse | null>(null)
  const [trends, setTrends] = useState<TrendPoint[]>([])
  const [trendGranularity, setTrendGranularity] = useState<'day' | 'week'>(
    'week',
  )

  const [loading, setLoading] = useState(initialState.accountId !== null)
  const [trendsLoading, setTrendsLoading] = useState(true)
  const [trendsError, setTrendsError] = useState<string | null>(null)
  const [heroesLoading, setHeroesLoading] = useState(true)
  const [heroesError, setHeroesError] = useState<string | null>(null)
  const [insightsLoading, setInsightsLoading] = useState(true)
  const [insightsError, setInsightsError] = useState<string | null>(null)
  const [insightsBreakdownLoading, setInsightsBreakdownLoading] = useState(true)
  const [insightsBreakdownError, setInsightsBreakdownError] = useState<
    string | null
  >(null)
  const [poolLoading, setPoolLoading] = useState(true)
  const [poolError, setPoolError] = useState<string | null>(null)
  const [matchHeroOptionsError, setMatchHeroOptionsError] = useState<
    string | null
  >(null)
  const [matchesLoading, setMatchesLoading] = useState(true)
  const [matchesError, setMatchesError] = useState<string | null>(null)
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
    const params = buildUrlSearchParams({
      activeTab,
      searchedId,
      mode,
      trendFilter,
      poolSortBy,
      poolWindow,
      attrFilter,
      minGamesOnly,
      heroSearch,
      matchResult,
      matchSide,
      matchParty,
      matchHeroId,
      matchWindow,
      matchSortBy,
      matchSortDir,
      matchOffset,
      insightsWindow,
      insightsTzMode,
    })
    const nextUrl = formatUrlFromParams(params)
    const currentUrl = `${window.location.pathname}${window.location.search}`
    if (nextUrl !== currentUrl) {
      window.history.replaceState(null, '', nextUrl)
    }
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
    matchResult,
    matchSide,
    matchParty,
    matchHeroId,
    matchWindow,
    matchSortBy,
    matchSortDir,
    matchOffset,
    insightsWindow,
    insightsTzMode,
  ])

  useEffect(() => {
    function handlePopState() {
      const next = readInitialUrlState()
      setActiveTab(next.tab)
      setAccountId(next.accountId ?? '')
      setSearchedId(next.accountId)
      if (next.accountId === null) {
        setPlayer(null)
        setError(null)
        setSyncNotice(null)
        setSyncError(null)
        setLoading(false)
      }
      setMode(next.mode)
      setTrendFilter(next.trendFilter)
      setPoolSortBy(next.poolSortBy)
      setPoolWindow(next.poolWindow)
      setAttrFilter(next.attrFilter)
      setMinGamesOnly(next.minGamesOnly)
      setHeroSearch(next.heroSearch)
      setMatchResult(next.matchResult)
      setMatchSide(next.matchSide)
      setMatchParty(next.matchParty)
      setMatchHeroId(next.matchHeroId)
      setMatchWindow(next.matchWindow)
      setMatchSortBy(next.matchSortBy)
      setMatchSortDir(next.matchSortDir)
      setMatchOffset(next.matchOffset)
      setInsightsWindow(next.insightsWindow)
      setInsightsTzMode(next.insightsTzMode)
    }

    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  useEffect(() => {
    if (!searchedId) return
    const currentId = searchedId
    const controller = new AbortController()

    async function loadSummary() {
      setLoading(true)
      setError(null)

      try {
        const summaryData = await fetchPlayerSummary({
          accountId: currentId,
          mode,
          signal: controller.signal,
        })

        setPlayer(summaryData)

        const resolvedLabel =
          summaryData.profile?.persona_name?.trim() ||
          `Account ${currentId.slice(-4)}`

        setSavedAccounts((prev) => {
          const existing = prev.find((item) => item.accountId === currentId)
          if (existing) {
            if (existing.label === resolvedLabel) return prev
            return prev.map((item) =>
              item.accountId === currentId
                ? { ...item, label: resolvedLabel }
                : item,
            )
          }
          return [
            { accountId: currentId, label: resolvedLabel, pinned: false },
            ...prev,
          ].slice(0, MAX_SAVED_ACCOUNTS)
        })
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return
        }
        setPlayer(null)
        setInsights([])
        setInsightsError(null)
        setError(
          err instanceof Error
            ? err.message
            : `Could not reach the analytics API for account ${currentId}. Check that the server is running and retry.`,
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
    if (!searchedId || activeTab !== 'overview') return
    const currentId = searchedId
    const controller = new AbortController()

    async function loadInsights() {
      setInsightsLoading(true)
      setInsightsError(null)
      try {
        const insightsData = await fetchPlayerInsights({
          accountId: currentId,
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
        setInsightsError(
          err instanceof Error
            ? err.message
            : `Failed to fetch match patterns for account ${currentId}.`,
        )
      } finally {
        if (!controller.signal.aborted) {
          setInsightsLoading(false)
        }
      }
    }

    void loadInsights()
    return () => controller.abort()
  }, [activeTab, searchedId, mode, refreshTick, insightsRetryTick])

  useEffect(() => {
    if (!searchedId || activeTab !== 'overview') return
    const currentId = searchedId
    const controller = new AbortController()

    async function loadHeroes() {
      setHeroesLoading(true)
      setHeroesError(null)
      try {
        const data = await fetchPlayerHeroes({
          accountId: currentId,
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
            : `Failed to fetch hero performance for account ${currentId}.`,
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
    if (!searchedId || activeTab !== 'heroes') return
    const currentId = searchedId
    const controller = new AbortController()

    async function loadHeroPool() {
      setPoolLoading(true)
      setPoolError(null)
      try {
        const data = await fetchPlayerHeroes({
          accountId: currentId,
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
            : `Failed to fetch hero pool for account ${currentId}.`,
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
    if (!searchedId || activeTab !== 'matches') return
    const currentId = searchedId
    const controller = new AbortController()

    async function loadMatchHeroOptions() {
      setMatchHeroOptionsError(null)
      try {
        const data = await fetchPlayerHeroes({
          accountId: currentId,
          window: { kind: 'all' },
          sortBy: 'matches',
          minMatches: 1,
          limit: 200,
          mode: 'all',
          signal: controller.signal,
        })
        setMatchHeroOptions(data.heroes)
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return
        }
        setMatchHeroOptions([])
        setMatchHeroOptionsError(
          err instanceof Error
            ? err.message
            : 'Could not load hero filter options.',
        )
      }
    }

    void loadMatchHeroOptions()
    return () => controller.abort()
  }, [activeTab, searchedId, refreshTick])

  useEffect(() => {
    if (!searchedId || activeTab !== 'matches') return
    const currentId = searchedId
    const controller = new AbortController()

    async function loadMatches() {
      setMatchesLoading(true)
      setMatchesError(null)
      try {
        const data = await fetchPlayerMatches({
          accountId: currentId,
          mode,
          result: matchResult,
          side: matchSide,
          party: matchParty,
          heroId: matchHeroId,
          window: matchWindow,
          sortBy: matchSortBy,
          sortDir: matchSortDir,
          limit: MATCHES_PAGE_LIMIT,
          offset: matchOffset,
          signal: controller.signal,
        })
        setMatches(data.matches)
        setMatchesTotal(data.total)
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return
        }
        setMatches([])
        setMatchesTotal(0)
        setMatchesError(
          err instanceof Error
            ? err.message
            : `Failed to fetch match history for account ${currentId}.`,
        )
      } finally {
        if (!controller.signal.aborted) {
          setMatchesLoading(false)
        }
      }
    }

    void loadMatches()
    return () => controller.abort()
  }, [
    activeTab,
    searchedId,
    mode,
    matchResult,
    matchSide,
    matchParty,
    matchHeroId,
    matchWindow,
    matchSortBy,
    matchSortDir,
    matchOffset,
    refreshTick,
    matchesRetryTick,
  ])

  useEffect(() => {
    if (!searchedId || activeTab !== 'insights') return
    const currentId = searchedId
    const controller = new AbortController()
    const resolvedTz = insightsTzMode === 'utc' ? 'UTC' : localTz

    async function loadInsightsBreakdown() {
      setInsightsBreakdownLoading(true)
      setInsightsBreakdownError(null)
      try {
        const data = await fetchPlayerInsightsBreakdown({
          accountId: currentId,
          mode,
          window: insightsWindow,
          tz: resolvedTz,
          signal: controller.signal,
        })
        setInsightsBreakdown(data)
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return
        }
        if (
          resolvedTz !== 'UTC' &&
          err instanceof Error &&
          err.message.toLowerCase().includes('unknown iana timezone')
        ) {
          try {
            const fallbackData = await fetchPlayerInsightsBreakdown({
              accountId: currentId,
              mode,
              window: insightsWindow,
              tz: 'UTC',
              signal: controller.signal,
            })
            setInsightsBreakdown(fallbackData)
            return
          } catch (fallbackErr) {
            if (
              fallbackErr instanceof Error &&
              fallbackErr.name === 'AbortError'
            ) {
              return
            }
            setInsightsBreakdown(null)
            setInsightsBreakdownError(
              fallbackErr instanceof Error
                ? fallbackErr.message
                : `Failed to fetch insights breakdown for account ${currentId}.`,
            )
            return
          }
        }
        setInsightsBreakdown(null)
        setInsightsBreakdownError(
          err instanceof Error
            ? err.message
            : `Failed to fetch insights breakdown for account ${currentId}.`,
        )
      } finally {
        if (!controller.signal.aborted) {
          setInsightsBreakdownLoading(false)
        }
      }
    }

    void loadInsightsBreakdown()
    return () => controller.abort()
  }, [
    activeTab,
    searchedId,
    mode,
    insightsWindow,
    insightsTzMode,
    localTz,
    refreshTick,
    insightsBreakdownRetryTick,
  ])

  useEffect(() => {
    if (!searchedId || activeTab !== 'overview') return
    const currentId = searchedId
    const controller = new AbortController()

    async function loadTrends() {
      setTrendsLoading(true)
      setTrendsError(null)
      try {
        const data = await fetchPlayerTrends({
          accountId: currentId,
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
            : `Failed to fetch win rate trends for account ${currentId}.`,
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

  function pushNavigationState(
    nextTab: AppTab,
    nextHeroId: number | null,
    nextOffset = nextHeroId !== matchHeroId ? 0 : matchOffset,
    nextSearchedId: string | null = searchedId,
  ) {
    const params = buildUrlSearchParams({
      activeTab: nextTab,
      searchedId: nextSearchedId,
      mode,
      trendFilter,
      poolSortBy,
      poolWindow,
      attrFilter,
      minGamesOnly,
      heroSearch,
      matchResult,
      matchSide,
      matchParty,
      matchHeroId: nextHeroId,
      matchWindow,
      matchSortBy,
      matchSortDir,
      matchOffset: nextOffset,
      insightsWindow,
      insightsTzMode,
    })
    const nextUrl = formatUrlFromParams(params)
    const currentUrl = `${window.location.pathname}${window.location.search}`
    if (nextUrl !== currentUrl) {
      window.history.pushState(null, '', nextUrl)
    }
  }

  function handleTabChange(nextTab: AppTab) {
    if (nextTab === activeTab) return
    pushNavigationState(nextTab, matchHeroId)
    setActiveTab(nextTab)
  }

  function handleGoHome() {
    const currentUrl = `${window.location.pathname}${window.location.search}`
    if (currentUrl !== window.location.pathname) {
      window.history.pushState(null, '', window.location.pathname)
    }
    setSearchedId(null)
    setAccountId('')
    setActiveTab('overview')
    setPlayer(null)
    setError(null)
    setSyncNotice(null)
    setSyncError(null)
    setMatchHeroId(null)
    setMatchOffset(0)
    setLoading(false)
  }

  function handleInspectHeroMatches(targetHeroId: number) {
    pushNavigationState('matches', targetHeroId, 0)
    setActiveTab('matches')
    setMatchHeroId(targetHeroId)
    setMatchOffset(0)
  }

  function handleModeChange(nextMode: QueueMode) {
    setMode(nextMode)
    setMatchOffset(0)
  }

  function handleSelectAccount(nextId: string, label?: string) {
    const normalizedId = normalizeAccountIdParam(nextId)
    if (!normalizedId) {
      setError(
        'Enter a valid numeric Dota 2 Friend ID or pick a player from search.',
      )
      return
    }

    const nextTab: AppTab = searchedId === null ? 'overview' : activeTab
    const isAccountChange = normalizedId !== searchedId
    if (isAccountChange) {
      pushNavigationState(nextTab, null, 0, normalizedId)
      setLoading(true)
    }

    setError(null)
    setSyncNotice(null)
    setSyncError(null)
    setRemovedAccount(null)
    setMatchHeroId(null)
    setMatchOffset(0)
    if (searchedId === null) {
      setActiveTab('overview')
    }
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

    const nextAccounts = savedAccounts.filter(
      (item) => item.accountId !== targetId,
    )
    setRemovedAccount(target)
    setSavedAccounts(nextAccounts)

    if (targetId === searchedId) {
      const nextActiveId = nextAccounts[0]?.accountId ?? null
      setSyncNotice(null)
      setSyncError(null)
      setMatchHeroId(null)
      setMatchOffset(0)
      if (nextActiveId === null) {
        setSearchedId(null)
        setAccountId('')
        setActiveTab('overview')
        setPlayer(null)
        setError(null)
        setLoading(false)
      } else {
        setAccountId(nextActiveId)
        setSearchedId(nextActiveId)
        setLoading(true)
      }
    }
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

  function handleMatchSortChange(col: MatchSortMetric) {
    if (matchSortBy === col) {
      setMatchSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'))
    } else {
      setMatchSortBy(col)
      setMatchSortDir(col === 'deaths' ? 'asc' : 'desc')
    }
    setMatchOffset(0)
  }

  function handleResetMatchFilters() {
    setMode('all')
    setMatchResult('all')
    setMatchSide('all')
    setMatchParty('all')
    setMatchHeroId(null)
    setMatchWindow({ kind: 'days', days: 90 })
    setMatchOffset(0)
  }

  async function handleSync() {
    if (syncing || !searchedId) return
    const currentId = searchedId
    setSyncing(true)
    setSyncNotice(null)
    setSyncError(null)

    try {
      const result = await syncPlayerAccount({
        accountId: currentId,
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
    <main className="app-shell" id={searchedId === null ? 'landing' : activeTab}>
      {searchedId !== null && (
        <header className="topbar">
          <Navbar
            activeTab={activeTab}
            onTabChange={handleTabChange}
            onGoHome={handleGoHome}
          />
          <PlayerSearch
            accountId={accountId}
            loading={loading}
            onAccountIdChange={setAccountId}
            onSelectAccount={handleSelectAccount}
          />
        </header>
      )}

      {searchedId === null ? (
        <Landing
          accountId={accountId}
          loading={loading}
          error={error}
          savedAccounts={savedAccounts}
          removedAccount={removedAccount}
          onAccountIdChange={setAccountId}
          onSelectAccount={handleSelectAccount}
          onTogglePinAccount={handleTogglePinAccount}
          onRemoveSavedAccount={handleRemoveSavedAccount}
          onUndoRemoveAccount={handleUndoRemoveAccount}
        />
      ) : error ? (
        <section className="surface-flat feedback-card error-card" role="alert">
          <div className="feedback-body">
            <h2>Unable to load player data</h2>
            <p>{error}</p>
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
            <div className="heroes-header-skeleton" aria-hidden="true">
              <div className="skeleton-identity-group">
                <span className="skeleton-mini-avatar" />
                <div className="skeleton-banner-lines">
                  <span className="skeleton-value" />
                  <span className="skeleton-line" />
                </div>
              </div>
              <span className="skeleton-chip-group" />
            </div>
            <div className="heroes-filter-skeleton" aria-hidden="true">
              <span className="skeleton-line" style={{ width: 260, height: 28 }} />
              <span className="skeleton-line" style={{ width: 320, height: 30 }} />
            </div>
            <div className="heroes-loading-skeleton" aria-hidden="true">
              <span className="skeleton-line" style={{ width: '100%', height: 26 }} />
              {[1, 2, 3, 4, 5, 6].map((row) => (
                <span
                  key={row}
                  className="skeleton-line"
                  style={{ width: '100%', height: 34 }}
                />
              ))}
            </div>
          </div>
        ) : activeTab === 'matches' ? (
          <div className="overview-stack" aria-live="polite">
            <div className="heroes-header-skeleton" aria-hidden="true">
              <div className="skeleton-identity-group">
                <span className="skeleton-mini-avatar" />
                <div className="skeleton-banner-lines">
                  <span className="skeleton-value" />
                  <span className="skeleton-line" style={{ width: 150 }} />
                </div>
              </div>
              <span className="skeleton-chip-group" />
            </div>
            <div className="heroes-filter-skeleton" aria-hidden="true">
              <span className="skeleton-line" style={{ width: '100%', height: 30 }} />
            </div>
            <div className="heroes-loading-skeleton" aria-hidden="true">
              <span className="skeleton-line" style={{ width: '100%', height: 26 }} />
              {[1, 2, 3, 4, 5, 6, 7, 8].map((row) => (
                <span
                  key={row}
                  className="skeleton-line"
                  style={{ width: '100%', height: 38 }}
                />
              ))}
              <div className="skeleton-pagination-bar">
                <span className="skeleton-line" style={{ width: 140, height: 14 }} />
                <span className="skeleton-line" style={{ width: 136, height: 28 }} />
              </div>
            </div>
          </div>
        ) : activeTab === 'insights' ? (
          <div className="overview-stack" aria-live="polite">
            <div className="heroes-header-skeleton" aria-hidden="true">
              <div className="skeleton-identity-group">
                <span className="skeleton-mini-avatar" />
                <div className="skeleton-banner-lines">
                  <span className="skeleton-value" />
                  <span className="skeleton-line" style={{ width: 170 }} />
                </div>
              </div>
              <span className="skeleton-chip-group" />
            </div>
            <div className="heroes-filter-skeleton" aria-hidden="true">
              <span className="skeleton-line" style={{ width: 260, height: 30 }} />
            </div>
            <div className="heroes-loading-skeleton" aria-hidden="true">
              <span className="skeleton-line" style={{ width: 140, height: 16 }} />
              <span className="skeleton-line" style={{ width: '100%', height: 76 }} />
            </div>
            <div className="insights-two-col" aria-hidden="true">
              <div className="heroes-loading-skeleton">
                {[1, 2, 3, 4].map((row) => (
                  <span
                    key={row}
                    className="skeleton-line"
                    style={{ width: '100%', height: 32 }}
                  />
                ))}
              </div>
              <div className="heroes-loading-skeleton">
                {[1, 2, 3].map((row) => (
                  <span
                    key={row}
                    className="skeleton-line"
                    style={{ width: '100%', height: 32 }}
                  />
                ))}
              </div>
            </div>
            <div className="insights-two-col" aria-hidden="true">
              <div className="heroes-loading-skeleton">
                {[1, 2, 3, 4, 5].map((row) => (
                  <span
                    key={row}
                    className="skeleton-line"
                    style={{ width: '100%', height: 30 }}
                  />
                ))}
              </div>
              <div className="heroes-loading-skeleton">
                {[1, 2, 3, 4].map((row) => (
                  <span
                    key={row}
                    className="skeleton-line"
                    style={{ width: '100%', height: 30 }}
                  />
                ))}
              </div>
            </div>
            <div className="insights-two-col" aria-hidden="true">
              <div className="heroes-loading-skeleton">
                {[1, 2, 3].map((row) => (
                  <span
                    key={row}
                    className="skeleton-line"
                    style={{ width: '100%', height: 34 }}
                  />
                ))}
              </div>
              <div className="heroes-loading-skeleton">
                {[1, 2, 3].map((row) => (
                  <span
                    key={row}
                    className="skeleton-line"
                    style={{ width: '100%', height: 34 }}
                  />
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="overview-stack" aria-live="polite">
            <div className="player-banner-skeleton" aria-hidden="true">
              <div className="skeleton-identity-group">
                <span className="skeleton-avatar" />
                <div className="skeleton-banner-lines">
                  <span className="skeleton-value" />
                  <span className="skeleton-line" />
                </div>
              </div>
              <div className="skeleton-banner-right">
                <div className="skeleton-metrics-row">
                  {[1, 2, 3].map((idx) => (
                    <div key={idx} className="skeleton-metric-col">
                      <span className="skeleton-line" style={{ width: 52, height: 18 }} />
                      <span className="skeleton-line" style={{ width: 42, height: 11 }} />
                    </div>
                  ))}
                </div>
                <span className="skeleton-medal" />
              </div>
            </div>
            <div className="sub-bar-skeleton" aria-hidden="true">
              <span className="skeleton-chip-group" />
              <span className="skeleton-line" style={{ width: 180, height: 22 }} />
            </div>
            <div className="chart-skeleton" aria-hidden="true" />
            <div className="dotabuff-grid" aria-hidden="true">
              <div className="heroes-loading-skeleton">
                <span className="skeleton-line" style={{ width: 110, height: 16 }} />
                {[1, 2, 3, 4].map((row) => (
                  <span
                    key={row}
                    className="skeleton-line"
                    style={{ width: '100%', height: 32 }}
                  />
                ))}
              </div>
              <div className="heroes-loading-skeleton">
                <span className="skeleton-line" style={{ width: 120, height: 16 }} />
                {[1, 2, 3].map((row) => (
                  <span
                    key={row}
                    className="skeleton-line"
                    style={{ width: '100%', height: 42 }}
                  />
                ))}
              </div>
            </div>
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
            syncing={syncing}
            onModeChange={handleModeChange}
            onSortChange={setPoolSortBy}
            onWindowChange={setPoolWindow}
            onAttrFilterChange={setAttrFilter}
            onMinGamesOnlyChange={setMinGamesOnly}
            onHeroSearchChange={setHeroSearch}
            onInspectHeroMatches={handleInspectHeroMatches}
            onRetry={() => setPoolRetryTick((tick) => tick + 1)}
            onSync={handleSync}
          />
        ) : activeTab === 'matches' ? (
          <Matches
            player={player}
            matches={matches}
            total={matchesTotal}
            limit={MATCHES_PAGE_LIMIT}
            offset={matchOffset}
            heroOptions={matchHeroOptions}
            heroOptionsError={matchHeroOptionsError}
            mode={mode}
            result={matchResult}
            side={matchSide}
            party={matchParty}
            heroId={matchHeroId}
            windowFilter={matchWindow}
            sortBy={matchSortBy}
            sortDir={matchSortDir}
            loading={matchesLoading}
            error={matchesError}
            syncing={syncing}
            onModeChange={handleModeChange}
            onResultChange={(next) => {
              setMatchResult(next)
              setMatchOffset(0)
            }}
            onSideChange={(next) => {
              setMatchSide(next)
              setMatchOffset(0)
            }}
            onPartyChange={(next) => {
              setMatchParty(next)
              setMatchOffset(0)
            }}
            onHeroIdChange={(next) => {
              setMatchHeroId(next)
              setMatchOffset(0)
            }}
            onWindowChange={(next) => {
              setMatchWindow(next)
              setMatchOffset(0)
            }}
            onSortChange={handleMatchSortChange}
            onOffsetChange={setMatchOffset}
            onResetFilters={handleResetMatchFilters}
            onRetry={() => setMatchesRetryTick((tick) => tick + 1)}
            onSync={handleSync}
          />
        ) : activeTab === 'insights' ? (
          <Insights
            player={player}
            breakdown={insightsBreakdown}
            mode={mode}
            windowFilter={insightsWindow}
            tzMode={insightsTzMode}
            localTz={localTz}
            loading={insightsBreakdownLoading}
            error={insightsBreakdownError}
            syncing={syncing}
            onModeChange={handleModeChange}
            onWindowChange={setInsightsWindow}
            onTzModeChange={setInsightsTzMode}
            onInspectHeroMatches={handleInspectHeroMatches}
            onRetry={() => setInsightsBreakdownRetryTick((tick) => tick + 1)}
            onSync={handleSync}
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
            insightsLoading={insightsLoading}
            insightsError={insightsError}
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
            onModeChange={handleModeChange}
            onTrendFilterChange={setTrendFilter}
            onHeroSortChange={setHeroSortBy}
            onHeroWindowChange={setHeroWindow}
            onInspectHeroMatches={handleInspectHeroMatches}
            onRetryTrends={() => setTrendsRetryTick((tick) => tick + 1)}
            onRetryHeroes={() => setHeroesRetryTick((tick) => tick + 1)}
            onRetryInsights={() => setInsightsRetryTick((tick) => tick + 1)}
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
