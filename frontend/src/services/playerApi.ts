import type {
  ActivityCalendarDay,
  BestHero,
  GamePaceBucket,
  HeroesResponse,
  HeroSortMetric,
  HeroStat,
  HeroWindowFilter,
  InsightItem,
  InsightsBreakdownResponse,
  InsightsBreakdownSummary,
  InsightsHeroPool,
  InsightsResponse,
  LobbySplits,
  MatchesResponse,
  MatchItem,
  MatchPartyFilter,
  MatchResultFilter,
  MatchSideFilter,
  MatchSortMetric,
  PaceBucket,
  PartySplitBucket,
  PartySplits,
  PlayerProfile,
  PlayerSearchResponse,
  PlayerSearchResult,
  PlayerSummary,
  PoolHighlightHero,
  QueueMode,
  QueueModeSplitBucket,
  SideSplitBucket,
  SortDirection,
  StreakOutcomeBucket,
  SyncResponse,
  TimeOfDayBucket,
  TrendFilter,
  TrendPoint,
  TrendsResponse,
} from '../types/player'

const API_BASE_URL =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)
    ?.trim()
    .replace(/\/+$/, '') ?? ''

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isStringOrNull(value: unknown): value is string | null {
  return typeof value === 'string' || value === null
}

function isNumberOrNull(value: unknown): value is number | null {
  return typeof value === 'number' || value === null
}

function isQueueMode(value: unknown): value is QueueMode {
  return (
    value === 'all' ||
    value === 'ranked' ||
    value === 'unranked' ||
    value === 'turbo'
  )
}

function isPlayerProfile(value: unknown): value is PlayerProfile {
  if (!isRecord(value)) return false
  return (
    isStringOrNull(value.persona_name) &&
    isStringOrNull(value.avatar_url) &&
    isStringOrNull(value.profile_url) &&
    isNumberOrNull(value.rank_tier) &&
    isNumberOrNull(value.leaderboard_rank) &&
    isNumberOrNull(value.estimated_mmr)
  )
}

function isBestHero(value: unknown): value is BestHero {
  if (!isRecord(value)) return false
  return (
    typeof value.hero_id === 'number' &&
    typeof value.hero_name === 'string' &&
    isStringOrNull(value.hero_image) &&
    typeof value.matches_played === 'number' &&
    typeof value.wins === 'number' &&
    typeof value.win_rate === 'number'
  )
}

function isPlayerSummary(value: unknown): value is PlayerSummary {
  if (!isRecord(value)) return false
  return (
    typeof value.account_id === 'number' &&
    isQueueMode(value.mode) &&
    typeof value.total_matches === 'number' &&
    typeof value.recent_wins === 'number' &&
    typeof value.win_rate === 'number' &&
    isNumberOrNull(value.avg_duration_seconds) &&
    typeof value.weekly_matches === 'number' &&
    typeof value.weekly_win_rate === 'number' &&
    typeof value.stored_matches === 'number' &&
    isStringOrNull(value.last_match_played_at) &&
    isStringOrNull(value.last_synced_at) &&
    (value.profile === null || isPlayerProfile(value.profile)) &&
    (value.best_hero === null || isBestHero(value.best_hero))
  )
}

function isTrendPoint(value: unknown): value is TrendPoint {
  if (!isRecord(value)) return false
  return (
    typeof value.week_start === 'string' &&
    typeof value.matches_played === 'number' &&
    typeof value.wins === 'number' &&
    typeof value.losses === 'number' &&
    typeof value.win_rate === 'number'
  )
}

function isTrendsResponse(value: unknown): value is TrendsResponse {
  if (!isRecord(value)) return false
  return (
    typeof value.account_id === 'number' &&
    isQueueMode(value.mode) &&
    typeof value.days === 'number' &&
    (value.granularity === 'day' || value.granularity === 'week') &&
    Array.isArray(value.points) &&
    value.points.every(isTrendPoint)
  )
}

function isHeroSortMetric(value: unknown): value is HeroSortMetric {
  return (
    value === 'win_rate' ||
    value === 'matches' ||
    value === 'net_wins' ||
    value === 'kda' ||
    value === 'kills' ||
    value === 'low_deaths' ||
    value === 'recent'
  )
}

function isHeroStat(value: unknown): value is HeroStat {
  if (!isRecord(value)) return false
  return (
    typeof value.hero_id === 'number' &&
    typeof value.hero_name === 'string' &&
    isStringOrNull(value.hero_image) &&
    isStringOrNull(value.primary_attr) &&
    typeof value.matches_played === 'number' &&
    typeof value.wins === 'number' &&
    typeof value.losses === 'number' &&
    typeof value.net_wins === 'number' &&
    typeof value.win_rate === 'number' &&
    typeof value.qualified === 'boolean' &&
    isNumberOrNull(value.avg_kills) &&
    isNumberOrNull(value.avg_deaths) &&
    isNumberOrNull(value.avg_assists) &&
    isNumberOrNull(value.avg_kda) &&
    isStringOrNull(value.last_played_at)
  )
}

function isHeroesResponse(value: unknown): value is HeroesResponse {
  if (!isRecord(value)) return false
  return (
    typeof value.account_id === 'number' &&
    isQueueMode(value.mode) &&
    isNumberOrNull(value.window_days) &&
    isHeroSortMetric(value.sort_by) &&
    typeof value.min_matches === 'number' &&
    Array.isArray(value.heroes) &&
    value.heroes.every(isHeroStat)
  )
}

function isPaceBucket(value: unknown): value is PaceBucket {
  if (!isRecord(value)) return false
  return (
    typeof value.label === 'string' &&
    typeof value.matches_played === 'number' &&
    typeof value.wins === 'number' &&
    typeof value.losses === 'number' &&
    typeof value.win_rate === 'number'
  )
}

function isInsightItem(value: unknown): value is InsightItem {
  if (!isRecord(value)) return false
  const toneValid =
    value.tone === 'win' || value.tone === 'loss' || value.tone === 'neutral'
  const bucketsValid =
    value.buckets === null ||
    value.buckets === undefined ||
    (Array.isArray(value.buckets) && value.buckets.every(isPaceBucket))

  return (
    typeof value.key === 'string' &&
    typeof value.title === 'string' &&
    typeof value.text === 'string' &&
    typeof value.sample_size === 'number' &&
    typeof value.win_rate === 'number' &&
    toneValid &&
    bucketsValid
  )
}

function isInsightsResponse(value: unknown): value is InsightsResponse {
  if (!isRecord(value)) return false
  return (
    typeof value.account_id === 'number' &&
    isQueueMode(value.mode) &&
    typeof value.days === 'number' &&
    Array.isArray(value.insights) &&
    value.insights.every(isInsightItem)
  )
}

function isSyncResponse(value: unknown): value is SyncResponse {
  if (!isRecord(value)) return false
  return (
    typeof value.account_id === 'number' &&
    typeof value.fetched_matches === 'number' &&
    typeof value.inserted_matches === 'number' &&
    typeof value.stored_matches === 'number' &&
    typeof value.last_synced_at === 'string'
  )
}

function isPlayerSearchResult(value: unknown): value is PlayerSearchResult {
  if (!isRecord(value)) return false
  return (
    typeof value.account_id === 'number' &&
    typeof value.persona_name === 'string' &&
    isStringOrNull(value.avatar_url) &&
    isStringOrNull(value.last_match_time) &&
    isNumberOrNull(value.similarity)
  )
}

function isPlayerSearchResponse(value: unknown): value is PlayerSearchResponse {
  if (!isRecord(value)) return false
  return (
    typeof value.query === 'string' &&
    Array.isArray(value.results) &&
    value.results.every(isPlayerSearchResult)
  )
}

function isMatchResultFilter(value: unknown): value is MatchResultFilter {
  return value === 'all' || value === 'win' || value === 'loss'
}

function isMatchSideFilter(value: unknown): value is MatchSideFilter {
  return value === 'all' || value === 'radiant' || value === 'dire'
}

function isMatchPartyFilter(value: unknown): value is MatchPartyFilter {
  return value === 'all' || value === 'solo' || value === 'party'
}

function isMatchSortMetric(value: unknown): value is MatchSortMetric {
  return (
    value === 'date' ||
    value === 'duration' ||
    value === 'kills' ||
    value === 'deaths' ||
    value === 'assists' ||
    value === 'kda'
  )
}

function isSortDirection(value: unknown): value is SortDirection {
  return value === 'asc' || value === 'desc'
}

function isBooleanOrNull(value: unknown): value is boolean | null {
  return typeof value === 'boolean' || value === null
}

function isMatchItem(value: unknown): value is MatchItem {
  if (!isRecord(value)) return false
  return (
    typeof value.match_id === 'number' &&
    typeof value.hero_id === 'number' &&
    typeof value.hero_name === 'string' &&
    isStringOrNull(value.hero_image) &&
    isStringOrNull(value.primary_attr) &&
    typeof value.player_slot === 'number' &&
    (value.side === 'radiant' || value.side === 'dire') &&
    typeof value.is_win === 'boolean' &&
    (value.result === 'win' || value.result === 'loss') &&
    typeof value.start_time === 'number' &&
    typeof value.played_at === 'string' &&
    isNumberOrNull(value.duration_seconds) &&
    isNumberOrNull(value.lobby_type) &&
    isNumberOrNull(value.game_mode) &&
    typeof value.mode_label === 'string' &&
    isNumberOrNull(value.party_size) &&
    isBooleanOrNull(value.is_party) &&
    isNumberOrNull(value.kills) &&
    isNumberOrNull(value.deaths) &&
    isNumberOrNull(value.assists) &&
    isNumberOrNull(value.kda)
  )
}

function isMatchesResponse(value: unknown): value is MatchesResponse {
  if (!isRecord(value)) return false
  return (
    typeof value.account_id === 'number' &&
    isQueueMode(value.mode) &&
    isMatchResultFilter(value.result) &&
    isMatchSideFilter(value.side) &&
    isMatchPartyFilter(value.party) &&
    isNumberOrNull(value.hero_id) &&
    isNumberOrNull(value.window_days) &&
    isMatchSortMetric(value.sort_by) &&
    isSortDirection(value.sort_dir) &&
    typeof value.limit === 'number' &&
    typeof value.offset === 'number' &&
    typeof value.total === 'number' &&
    Array.isArray(value.matches) &&
    value.matches.every(isMatchItem)
  )
}

function isInsightsBreakdownSummary(
  value: unknown,
): value is InsightsBreakdownSummary {
  if (!isRecord(value)) return false
  return (
    typeof value.total_matches === 'number' &&
    typeof value.wins === 'number' &&
    typeof value.losses === 'number' &&
    typeof value.win_rate === 'number'
  )
}

function isActivityCalendarDay(value: unknown): value is ActivityCalendarDay {
  if (!isRecord(value)) return false
  return (
    typeof value.date === 'string' &&
    typeof value.matches_played === 'number' &&
    typeof value.wins === 'number' &&
    typeof value.losses === 'number' &&
    isNumberOrNull(value.win_rate)
  )
}

function isTimeOfDayBucket(value: unknown): value is TimeOfDayBucket {
  if (!isRecord(value)) return false
  const keyValid =
    value.key === 'morning' ||
    value.key === 'afternoon' ||
    value.key === 'evening' ||
    value.key === 'late_night'
  return (
    keyValid &&
    typeof value.label === 'string' &&
    typeof value.hours_label === 'string' &&
    typeof value.matches_played === 'number' &&
    typeof value.wins === 'number' &&
    typeof value.losses === 'number' &&
    isNumberOrNull(value.win_rate)
  )
}

function isGamePaceBucket(value: unknown): value is GamePaceBucket {
  if (!isRecord(value)) return false
  const keyValid =
    value.key === 'fast' || value.key === 'mid' || value.key === 'late'
  return (
    keyValid &&
    typeof value.label === 'string' &&
    typeof value.matches_played === 'number' &&
    typeof value.wins === 'number' &&
    typeof value.losses === 'number' &&
    isNumberOrNull(value.win_rate) &&
    isNumberOrNull(value.avg_duration_seconds)
  )
}

function isSplitRecordBucket(
  value: unknown,
): value is SideSplitBucket | QueueModeSplitBucket | StreakOutcomeBucket {
  if (!isRecord(value)) return false
  return (
    typeof value.key === 'string' &&
    typeof value.label === 'string' &&
    typeof value.matches_played === 'number' &&
    typeof value.wins === 'number' &&
    typeof value.losses === 'number' &&
    isNumberOrNull(value.win_rate)
  )
}

function isPartySplitBucket(value: unknown): value is PartySplitBucket {
  if (!isRecord(value)) return false
  return (
    typeof value.matches_played === 'number' &&
    typeof value.wins === 'number' &&
    typeof value.losses === 'number' &&
    isNumberOrNull(value.win_rate)
  )
}

function isPartySplits(value: unknown): value is PartySplits {
  if (!isRecord(value)) return false
  return (
    isPartySplitBucket(value.solo) &&
    isPartySplitBucket(value.party) &&
    typeof value.unknown_matches === 'number'
  )
}

function isLobbySplits(value: unknown): value is LobbySplits {
  if (!isRecord(value)) return false
  return (
    Array.isArray(value.side) &&
    value.side.every(isSplitRecordBucket) &&
    isPartySplits(value.party) &&
    Array.isArray(value.modes) &&
    value.modes.every(isSplitRecordBucket)
  )
}

function isPoolHighlightHero(value: unknown): value is PoolHighlightHero {
  if (!isRecord(value)) return false
  return (
    typeof value.hero_id === 'number' &&
    typeof value.hero_name === 'string' &&
    isStringOrNull(value.hero_image) &&
    isStringOrNull(value.primary_attr) &&
    typeof value.matches_played === 'number' &&
    typeof value.wins === 'number' &&
    typeof value.losses === 'number' &&
    typeof value.net_wins === 'number' &&
    typeof value.win_rate === 'number'
  )
}

function isInsightsHeroPool(value: unknown): value is InsightsHeroPool {
  if (!isRecord(value)) return false
  return (
    Array.isArray(value.climbers) &&
    value.climbers.every(isPoolHighlightHero) &&
    Array.isArray(value.traps) &&
    value.traps.every(isPoolHighlightHero)
  )
}

function isInsightsBreakdownResponse(
  value: unknown,
): value is InsightsBreakdownResponse {
  if (!isRecord(value)) return false
  return (
    typeof value.account_id === 'number' &&
    isQueueMode(value.mode) &&
    isNumberOrNull(value.window_days) &&
    typeof value.tz === 'string' &&
    isInsightsBreakdownSummary(value.summary) &&
    Array.isArray(value.activity_calendar) &&
    value.activity_calendar.every(isActivityCalendarDay) &&
    Array.isArray(value.time_of_day) &&
    value.time_of_day.every(isTimeOfDayBucket) &&
    Array.isArray(value.game_pace) &&
    value.game_pace.every(isGamePaceBucket) &&
    isLobbySplits(value.lobby_splits) &&
    Array.isArray(value.streak_outcomes) &&
    value.streak_outcomes.every(isSplitRecordBucket) &&
    isInsightsHeroPool(value.hero_pool)
  )
}

async function requestJson<T>(
  path: string,
  guard: (value: unknown) => value is T,
  init?: RequestInit,
): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, init)

  if (!response.ok) {
    let detail = `The API returned an error (${response.status}).`
    try {
      const errorBody: unknown = await response.json()
      if (isRecord(errorBody) && typeof errorBody.detail === 'string') {
        detail = errorBody.detail
      }
    } catch {
      // Fall back to status-based error when response body is not JSON.
    }
    throw new Error(detail)
  }

  const data: unknown = await response.json()
  if (!guard(data)) {
    throw new Error('The API returned an unexpected response shape.')
  }

  return data
}

export function fetchPlayerSummary(options: {
  accountId: string
  mode: QueueMode
  signal?: AbortSignal
}): Promise<PlayerSummary> {
  const params = new URLSearchParams({ mode: options.mode })
  return requestJson(
    `/api/players/${options.accountId}/summary?${params.toString()}`,
    isPlayerSummary,
    { signal: options.signal },
  )
}

export function fetchPlayerTrends(options: {
  accountId: string
  filter: TrendFilter
  mode: QueueMode
  signal?: AbortSignal
}): Promise<TrendsResponse> {
  const params = new URLSearchParams({ mode: options.mode })

  if (options.filter.kind === 'preset' || options.filter.kind === 'custom_days') {
    params.set('days', String(options.filter.days))
  } else {
    params.set('start_date', options.filter.startDate)
    params.set('end_date', options.filter.endDate)
  }

  return requestJson(
    `/api/players/${options.accountId}/trends?${params.toString()}`,
    isTrendsResponse,
    { signal: options.signal },
  )
}

export function fetchPlayerHeroes(options: {
  accountId: string
  window: HeroWindowFilter
  sortBy: HeroSortMetric
  minMatches?: number
  limit?: number
  mode: QueueMode
  signal?: AbortSignal
}): Promise<HeroesResponse> {
  const params = new URLSearchParams({
    min_matches: String(options.minMatches ?? 3),
    mode: options.mode,
    sort_by: options.sortBy,
  })
  if (options.window.kind === 'all') {
    params.set('all_time', 'true')
  } else {
    params.set('days', String(options.window.days))
  }
  if (options.limit !== undefined) {
    params.set('limit', String(options.limit))
  }

  return requestJson(
    `/api/players/${options.accountId}/heroes?${params.toString()}`,
    isHeroesResponse,
    { signal: options.signal },
  )
}

export function fetchPlayerInsights(options: {
  accountId: string
  days?: number
  mode: QueueMode
  signal?: AbortSignal
}): Promise<InsightsResponse> {
  const params = new URLSearchParams({
    days: String(options.days ?? 90),
    mode: options.mode,
  })
  return requestJson(
    `/api/players/${options.accountId}/insights?${params.toString()}`,
    isInsightsResponse,
    { signal: options.signal },
  )
}

export function syncPlayerAccount(options: {
  accountId: string
  days?: number
  signal?: AbortSignal
}): Promise<SyncResponse> {
  const params = new URLSearchParams({ days: String(options.days ?? 90) })
  return requestJson(
    `/api/players/${options.accountId}/sync?${params.toString()}`,
    isSyncResponse,
    { method: 'POST', signal: options.signal },
  )
}

export function searchPlayers(options: {
  query: string
  limit?: number
  signal?: AbortSignal
}): Promise<PlayerSearchResponse> {
  const params = new URLSearchParams({
    q: options.query,
    limit: String(options.limit ?? 8),
  })
  return requestJson(
    `/api/players/search?${params.toString()}`,
    isPlayerSearchResponse,
    { signal: options.signal },
  )
}

export function fetchPlayerMatches(options: {
  accountId: string
  mode: QueueMode
  result: MatchResultFilter
  side: MatchSideFilter
  party: MatchPartyFilter
  heroId: number | null
  window: HeroWindowFilter
  sortBy: MatchSortMetric
  sortDir: SortDirection
  limit?: number
  offset?: number
  signal?: AbortSignal
}): Promise<MatchesResponse> {
  const params = new URLSearchParams({
    mode: options.mode,
    result: options.result,
    side: options.side,
    party: options.party,
    sort_by: options.sortBy,
    sort_dir: options.sortDir,
    limit: String(options.limit ?? 25),
    offset: String(options.offset ?? 0),
  })

  if (options.heroId !== null && options.heroId > 0) {
    params.set('hero_id', String(options.heroId))
  }
  if (options.window.kind === 'all') {
    params.set('all_time', 'true')
  } else {
    params.set('days', String(options.window.days))
  }

  return requestJson(
    `/api/players/${options.accountId}/matches?${params.toString()}`,
    isMatchesResponse,
    { signal: options.signal },
  )
}

export function fetchPlayerInsightsBreakdown(options: {
  accountId: string
  mode: QueueMode
  window: HeroWindowFilter
  tz: string
  signal?: AbortSignal
}): Promise<InsightsBreakdownResponse> {
  const params = new URLSearchParams({
    mode: options.mode,
    tz: options.tz,
  })
  if (options.window.kind === 'all') {
    params.set('all_time', 'true')
  } else {
    params.set('days', String(options.window.days))
  }

  return requestJson(
    `/api/players/${options.accountId}/insights/breakdown?${params.toString()}`,
    isInsightsBreakdownResponse,
    { signal: options.signal },
  )
}
