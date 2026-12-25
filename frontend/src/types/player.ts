export type AppTab = 'overview' | 'heroes' | 'matches' | 'insights'

export type AttributeFilter = 'all' | 'str' | 'agi' | 'int' | 'uni'

export type QueueMode = 'all' | 'ranked' | 'unranked' | 'turbo'

export type MatchResultFilter = 'all' | 'win' | 'loss'

export type MatchSideFilter = 'all' | 'radiant' | 'dire'

export type MatchPartyFilter = 'all' | 'solo' | 'party'

export type MatchSortMetric =
  | 'date'
  | 'duration'
  | 'kills'
  | 'deaths'
  | 'assists'
  | 'kda'

export type SortDirection = 'asc' | 'desc'

export type HeroSortMetric =
  | 'win_rate'
  | 'matches'
  | 'net_wins'
  | 'kda'
  | 'kills'
  | 'low_deaths'
  | 'recent'

export type HeroWindowFilter =
  | { kind: 'days'; days: number }
  | { kind: 'all' }

export type PlayerProfile = {
  persona_name: string | null
  avatar_url: string | null
  profile_url: string | null
  rank_tier: number | null
  leaderboard_rank: number | null
  estimated_mmr: number | null
}

export type BestHero = {
  hero_id: number
  hero_name: string
  hero_image: string | null
  matches_played: number
  wins: number
  win_rate: number
}

export type PlayerSummary = {
  account_id: number
  mode: QueueMode
  total_matches: number
  recent_wins: number
  win_rate: number
  avg_duration_seconds: number | null
  weekly_matches: number
  weekly_win_rate: number
  stored_matches: number
  last_match_played_at: string | null
  last_synced_at: string | null
  profile: PlayerProfile | null
  best_hero: BestHero | null
}

export type TrendPoint = {
  week_start: string
  matches_played: number
  wins: number
  losses: number
  win_rate: number
}

export type TrendsResponse = {
  account_id: number
  mode: QueueMode
  days: number
  granularity: 'day' | 'week'
  points: TrendPoint[]
}

export type HeroStat = {
  hero_id: number
  hero_name: string
  hero_image: string | null
  primary_attr: string | null
  matches_played: number
  wins: number
  losses: number
  net_wins: number
  win_rate: number
  qualified: boolean
  avg_kills: number | null
  avg_deaths: number | null
  avg_assists: number | null
  avg_kda: number | null
  last_played_at: string | null
}

export type HeroesResponse = {
  account_id: number
  mode: QueueMode
  window_days: number | null
  sort_by: HeroSortMetric
  min_matches: number
  heroes: HeroStat[]
}

export type PaceBucket = {
  label: string
  matches_played: number
  wins: number
  losses: number
  win_rate: number
}

export type InsightTone = 'win' | 'loss' | 'neutral'

export type InsightItem = {
  key: string
  title: string
  text: string
  sample_size: number
  win_rate: number
  tone: InsightTone
  buckets: PaceBucket[] | null
}

export type InsightsResponse = {
  account_id: number
  mode: QueueMode
  days: number
  insights: InsightItem[]
}

export type SyncResponse = {
  account_id: number
  fetched_matches: number
  inserted_matches: number
  stored_matches: number
  last_synced_at: string
}

export type PlayerSearchResult = {
  account_id: number
  persona_name: string
  avatar_url: string | null
  last_match_time: string | null
  similarity: number | null
}

export type PlayerSearchResponse = {
  query: string
  results: PlayerSearchResult[]
}

export type SavedAccount = {
  accountId: string
  label: string
  pinned: boolean
}

export type MatchItem = {
  match_id: number
  hero_id: number
  hero_name: string
  hero_image: string | null
  primary_attr: string | null
  player_slot: number
  side: 'radiant' | 'dire'
  is_win: boolean
  result: 'win' | 'loss'
  start_time: number
  played_at: string
  duration_seconds: number | null
  lobby_type: number | null
  game_mode: number | null
  mode_label: string
  party_size: number | null
  is_party: boolean | null
  kills: number | null
  deaths: number | null
  assists: number | null
  kda: number | null
}

export type MatchesResponse = {
  account_id: number
  mode: QueueMode
  result: MatchResultFilter
  side: MatchSideFilter
  party: MatchPartyFilter
  hero_id: number | null
  window_days: number | null
  sort_by: MatchSortMetric
  sort_dir: SortDirection
  limit: number
  offset: number
  total: number
  matches: MatchItem[]
}

export type InsightsTzMode = 'local' | 'utc'

export type InsightsBreakdownSummary = {
  total_matches: number
  wins: number
  losses: number
  win_rate: number
}

export type ActivityCalendarDay = {
  date: string
  matches_played: number
  wins: number
  losses: number
  win_rate: number | null
}

export type TimeOfDayBucket = {
  key: 'morning' | 'afternoon' | 'evening' | 'late_night'
  label: string
  hours_label: string
  matches_played: number
  wins: number
  losses: number
  win_rate: number | null
}

export type GamePaceBucket = {
  key: 'fast' | 'mid' | 'late'
  label: string
  matches_played: number
  wins: number
  losses: number
  win_rate: number | null
  avg_duration_seconds: number | null
}

export type SideSplitBucket = {
  key: string
  label: string
  matches_played: number
  wins: number
  losses: number
  win_rate: number | null
}

export type PartySplitBucket = {
  matches_played: number
  wins: number
  losses: number
  win_rate: number | null
}

export type PartySplits = {
  solo: PartySplitBucket
  party: PartySplitBucket
  unknown_matches: number
}

export type QueueModeSplitBucket = {
  key: string
  label: string
  matches_played: number
  wins: number
  losses: number
  win_rate: number | null
}

export type LobbySplits = {
  side: SideSplitBucket[]
  party: PartySplits
  modes: QueueModeSplitBucket[]
}

export type StreakOutcomeBucket = {
  key: string
  label: string
  matches_played: number
  wins: number
  losses: number
  win_rate: number | null
}

export type PoolHighlightHero = {
  hero_id: number
  hero_name: string
  hero_image: string | null
  primary_attr: string | null
  matches_played: number
  wins: number
  losses: number
  net_wins: number
  win_rate: number
}

export type InsightsHeroPool = {
  climbers: PoolHighlightHero[]
  traps: PoolHighlightHero[]
}

export type InsightsBreakdownResponse = {
  account_id: number
  mode: QueueMode
  window_days: number | null
  tz: string
  summary: InsightsBreakdownSummary
  activity_calendar: ActivityCalendarDay[]
  time_of_day: TimeOfDayBucket[]
  game_pace: GamePaceBucket[]
  lobby_splits: LobbySplits
  streak_outcomes: StreakOutcomeBucket[]
  hero_pool: InsightsHeroPool
}

export type TrendFilter =
  | { kind: 'preset'; days: 7 | 14 | 30 | 90 }
  | { kind: 'custom_days'; days: number; label: string }
  | { kind: 'custom_dates'; startDate: string; endDate: string; label: string }
