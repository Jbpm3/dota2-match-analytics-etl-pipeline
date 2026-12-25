import type {
  AppTab,
  AttributeFilter,
  HeroSortMetric,
  HeroWindowFilter,
  InsightsTzMode,
  MatchPartyFilter,
  MatchResultFilter,
  MatchSideFilter,
  MatchSortMetric,
  QueueMode,
  SortDirection,
  TrendFilter,
} from '../types/player'
import { isHeroSortMetric } from './heroMeta'

export const STEAM64_BASE = 76561197960265728n
const MAX_UINT32 = 4_294_967_295n

export function normalizeAccountIdParam(raw: string | null): string | null {
  if (!raw) return null
  const trimmed = raw.trim()
  if (!/^\d+$/.test(trimmed)) return null

  try {
    const parsed = BigInt(trimmed)
    if (parsed >= 1n && parsed <= MAX_UINT32) {
      return parsed.toString()
    }
    if (parsed > STEAM64_BASE) {
      const converted = parsed - STEAM64_BASE
      if (converted >= 1n && converted <= MAX_UINT32) {
        return converted.toString()
      }
    }
    return null
  } catch {
    return null
  }
}

export type InitialUrlState = {
  tab: AppTab
  accountId: string | null
  mode: QueueMode
  trendFilter: TrendFilter
  poolSortBy: HeroSortMetric
  poolWindow: HeroWindowFilter
  attrFilter: AttributeFilter
  minGamesOnly: boolean
  heroSearch: string
  matchResult: MatchResultFilter
  matchSide: MatchSideFilter
  matchParty: MatchPartyFilter
  matchHeroId: number | null
  matchWindow: HeroWindowFilter
  matchSortBy: MatchSortMetric
  matchSortDir: SortDirection
  matchOffset: number
  insightsWindow: HeroWindowFilter
  insightsTzMode: InsightsTzMode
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
  return (
    value === 'overview' ||
    value === 'heroes' ||
    value === 'matches' ||
    value === 'insights'
  )
}

function isInsightsTzMode(value: string | null): value is InsightsTzMode {
  return value === 'local' || value === 'utc'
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

function isMatchResultFilter(value: string | null): value is MatchResultFilter {
  return value === 'all' || value === 'win' || value === 'loss'
}

function isMatchSideFilter(value: string | null): value is MatchSideFilter {
  return value === 'all' || value === 'radiant' || value === 'dire'
}

function isMatchPartyFilter(value: string | null): value is MatchPartyFilter {
  return value === 'all' || value === 'solo' || value === 'party'
}

function isMatchSortMetric(value: string | null): value is MatchSortMetric {
  return (
    value === 'date' ||
    value === 'duration' ||
    value === 'kills' ||
    value === 'deaths' ||
    value === 'assists' ||
    value === 'kda'
  )
}

function isSortDirection(value: string | null): value is SortDirection {
  return value === 'asc' || value === 'desc'
}

function parseWindowParam(raw: string | null): HeroWindowFilter {
  if (raw === 'all') return { kind: 'all' }
  if (raw) {
    const parsed = Number(raw)
    if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 365) {
      return { kind: 'days', days: parsed }
    }
  }
  return { kind: 'days', days: 90 }
}

function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(`${value}T00:00:00Z`)
  if (Number.isNaN(parsed.getTime())) return false
  return parsed.toISOString().slice(0, 10) === value
}

function parseTrendFilter(params: URLSearchParams): TrendFilter {
  const start = params.get('start')
  const end = params.get('end')
  if (
    start &&
    end &&
    isValidIsoDate(start) &&
    isValidIsoDate(end) &&
    start <= end
  ) {
    return {
      kind: 'custom_dates',
      startDate: start,
      endDate: end,
      label: `${start} – ${end}`,
    }
  }

  const rawDays = Number(params.get('days'))
  if (rawDays === 7 || rawDays === 14 || rawDays === 30 || rawDays === 90) {
    return { kind: 'preset', days: rawDays }
  }
  if (Number.isInteger(rawDays) && rawDays >= 1 && rawDays <= 365) {
    return {
      kind: 'custom_days',
      days: rawDays,
      label: `last ${rawDays}d`,
    }
  }

  return { kind: 'preset', days: 90 }
}

export function readInitialUrlState(): InitialUrlState {
  const params = new URLSearchParams(window.location.search)
  const rawTab = params.get('tab')
  const tab: AppTab = isAppTab(rawTab) ? rawTab : 'overview'

  const accountId = normalizeAccountIdParam(params.get('account'))

  const rawMode = params.get('mode')
  const mode: QueueMode = isQueueMode(rawMode) ? rawMode : 'all'

  const rawPoolSort = params.get('pool_sort')
  const poolSortBy: HeroSortMetric = isHeroSortMetric(rawPoolSort)
    ? rawPoolSort
    : 'matches'

  const rawAttr = params.get('attr')
  const attrFilter: AttributeFilter = isAttributeFilter(rawAttr)
    ? rawAttr
    : 'all'

  const rawMatchResult = params.get('m_result')
  const matchResult: MatchResultFilter = isMatchResultFilter(rawMatchResult)
    ? rawMatchResult
    : 'all'

  const rawMatchSide = params.get('m_side')
  const matchSide: MatchSideFilter = isMatchSideFilter(rawMatchSide)
    ? rawMatchSide
    : 'all'

  const rawMatchParty = params.get('m_party')
  const matchParty: MatchPartyFilter = isMatchPartyFilter(rawMatchParty)
    ? rawMatchParty
    : 'all'

  const rawMatchHero = Number(params.get('m_hero'))
  const matchHeroId =
    Number.isInteger(rawMatchHero) && rawMatchHero > 0 ? rawMatchHero : null

  const rawMatchSort = params.get('m_sort')
  const matchSortBy: MatchSortMetric = isMatchSortMetric(rawMatchSort)
    ? rawMatchSort
    : 'date'

  const rawMatchDir = params.get('m_dir')
  const matchSortDir: SortDirection = isSortDirection(rawMatchDir)
    ? rawMatchDir
    : 'desc'

  const rawMatchOffset = Number(params.get('m_offset'))
  const matchOffset =
    Number.isInteger(rawMatchOffset) &&
    rawMatchOffset >= 0 &&
    rawMatchOffset <= 50_000
      ? rawMatchOffset
      : 0

  const rawInsightsTz = params.get('i_tz')
  const insightsTzMode: InsightsTzMode = isInsightsTzMode(rawInsightsTz)
    ? rawInsightsTz
    : 'local'

  return {
    tab,
    accountId,
    mode,
    trendFilter: parseTrendFilter(params),
    poolSortBy,
    poolWindow: parseWindowParam(params.get('pool_days')),
    attrFilter,
    minGamesOnly: params.get('min3') === '1',
    heroSearch: params.get('q') ?? '',
    matchResult,
    matchSide,
    matchParty,
    matchHeroId,
    matchWindow: parseWindowParam(params.get('m_days')),
    matchSortBy,
    matchSortDir,
    matchOffset,
    insightsWindow: parseWindowParam(params.get('i_days')),
    insightsTzMode,
  }
}

export function buildUrlSearchParams(state: {
  activeTab: AppTab
  searchedId: string | null
  mode: QueueMode
  trendFilter: TrendFilter
  poolSortBy: HeroSortMetric
  poolWindow: HeroWindowFilter
  attrFilter: AttributeFilter
  minGamesOnly: boolean
  heroSearch: string
  matchResult: MatchResultFilter
  matchSide: MatchSideFilter
  matchParty: MatchPartyFilter
  matchHeroId: number | null
  matchWindow: HeroWindowFilter
  matchSortBy: MatchSortMetric
  matchSortDir: SortDirection
  matchOffset: number
  insightsWindow: HeroWindowFilter
  insightsTzMode: InsightsTzMode
}): URLSearchParams {
  const params = new URLSearchParams()
  if (state.searchedId === null) {
    return params
  }
  if (state.activeTab !== 'overview') {
    params.set('tab', state.activeTab)
  }
  params.set('account', state.searchedId)
  if (state.mode !== 'all') {
    params.set('mode', state.mode)
  }
  if (state.activeTab === 'overview') {
    if (state.trendFilter.kind === 'custom_dates') {
      params.set('start', state.trendFilter.startDate)
      params.set('end', state.trendFilter.endDate)
    } else if (state.trendFilter.days !== 90) {
      params.set('days', String(state.trendFilter.days))
    }
  } else if (state.activeTab === 'heroes') {
    if (state.poolSortBy !== 'matches') {
      params.set('pool_sort', state.poolSortBy)
    }
    if (state.poolWindow.kind === 'all') {
      params.set('pool_days', 'all')
    } else if (state.poolWindow.days !== 90) {
      params.set('pool_days', String(state.poolWindow.days))
    }
    if (state.attrFilter !== 'all') {
      params.set('attr', state.attrFilter)
    }
    if (state.minGamesOnly) {
      params.set('min3', '1')
    }
    if (state.heroSearch.trim()) {
      params.set('q', state.heroSearch.trim())
    }
  } else if (state.activeTab === 'matches') {
    if (state.matchResult !== 'all') {
      params.set('m_result', state.matchResult)
    }
    if (state.matchSide !== 'all') {
      params.set('m_side', state.matchSide)
    }
    if (state.matchParty !== 'all') {
      params.set('m_party', state.matchParty)
    }
    if (state.matchHeroId !== null) {
      params.set('m_hero', String(state.matchHeroId))
    }
    if (state.matchWindow.kind === 'all') {
      params.set('m_days', 'all')
    } else if (state.matchWindow.days !== 90) {
      params.set('m_days', String(state.matchWindow.days))
    }
    if (state.matchSortBy !== 'date') {
      params.set('m_sort', state.matchSortBy)
    }
    if (state.matchSortDir !== 'desc') {
      params.set('m_dir', state.matchSortDir)
    }
    if (state.matchOffset > 0) {
      params.set('m_offset', String(state.matchOffset))
    }
  } else if (state.activeTab === 'insights') {
    if (state.insightsWindow.kind === 'all') {
      params.set('i_days', 'all')
    } else if (state.insightsWindow.days !== 90) {
      params.set('i_days', String(state.insightsWindow.days))
    }
    if (state.insightsTzMode !== 'local') {
      params.set('i_tz', state.insightsTzMode)
    }
  }
  return params
}
