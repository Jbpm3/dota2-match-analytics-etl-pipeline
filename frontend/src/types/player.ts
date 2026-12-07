export type BestHero = {
  hero_id: number
  hero_name: string
  matches_played: number
  wins: number
  win_rate: number
}

export type PlayerSummary = {
  account_id: number
  total_matches: number
  win_rate: number
  weekly_matches: number
  weekly_win_rate: number
  best_hero: BestHero | null
}
