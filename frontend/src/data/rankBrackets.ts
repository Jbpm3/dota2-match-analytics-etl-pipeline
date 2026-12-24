export type RankBracket = {
  tier: number
  name: string
  color: string
  stars: readonly [string, string, string, string, string] | null
  immortalRange?: string
}

export type DecodedRank = {
  tier: number
  star: number
  label: string
  roman: string
  range: string
  color: string
  medalIconUrl: string
  starIconUrl: string | null
}

const OPENDOTA_RANK_ASSET_BASE =
  'https://www.opendota.com/assets/images/dota2/rank_icons'

export const RANK_BRACKETS: readonly RankBracket[] = [
  {
    tier: 1,
    name: 'Herald',
    color: '#9BA3A8',
    stars: ['0–153', '154–307', '308–461', '462–615', '616–769'],
  },
  {
    tier: 2,
    name: 'Guardian',
    color: '#B59B78',
    stars: ['770–923', '924–1,077', '1,078–1,231', '1,232–1,385', '1,386–1,539'],
  },
  {
    tier: 3,
    name: 'Crusader',
    color: '#8FD16A',
    stars: ['1,540–1,693', '1,694–1,847', '1,848–2,001', '2,002–2,155', '2,156–2,309'],
  },
  {
    tier: 4,
    name: 'Archon',
    color: '#5FB4E5',
    stars: ['2,310–2,463', '2,464–2,617', '2,618–2,771', '2,772–2,925', '2,926–3,079'],
  },
  {
    tier: 5,
    name: 'Legend',
    color: '#E07070',
    stars: ['3,080–3,233', '3,234–3,387', '3,388–3,541', '3,542–3,695', '3,696–3,849'],
  },
  {
    tier: 6,
    name: 'Ancient',
    color: '#C793E0',
    stars: ['3,850–4,003', '4,004–4,157', '4,158–4,311', '4,312–4,465', '4,466–4,619'],
  },
  {
    tier: 7,
    name: 'Divine',
    color: '#F2C14E',
    stars: ['4,620–4,819', '4,820–5,019', '5,020–5,219', '5,220–5,419', '5,420–5,619'],
  },
  {
    tier: 8,
    name: 'Immortal',
    color: '#FF8A3D',
    stars: null,
    immortalRange: '5,620+ MMR (Regional Leaderboard)',
  },
] as const

const ROMAN_STARS = ['', 'I', 'II', 'III', 'IV', 'V'] as const

export function decodeRankTier(
  rankTier: number | null,
  leaderboardRank: number | null,
): DecodedRank {
  if (rankTier === null || rankTier < 10) {
    return {
      tier: 0,
      star: 0,
      label: 'Unranked',
      roman: '—',
      range: 'Calibrating / Private',
      color: '#B5A197',
      medalIconUrl: `${OPENDOTA_RANK_ASSET_BASE}/rank_icon_0.png`,
      starIconUrl: null,
    }
  }

  const tier = Math.floor(rankTier / 10)
  const rawStar = rankTier % 10
  const bracket = RANK_BRACKETS.find((item) => item.tier === tier)

  if (!bracket) {
    return {
      tier: 0,
      star: 0,
      label: 'Unranked',
      roman: '—',
      range: 'Calibrating / Private',
      color: '#B5A197',
      medalIconUrl: `${OPENDOTA_RANK_ASSET_BASE}/rank_icon_0.png`,
      starIconUrl: null,
    }
  }

  if (tier === 8) {
    const iconVariant =
      leaderboardRank !== null && leaderboardRank <= 10
        ? 'rank_icon_8c.png'
        : leaderboardRank !== null && leaderboardRank <= 100
          ? 'rank_icon_8b.png'
          : 'rank_icon_8.png'

    return {
      tier: 8,
      star: 0,
      label:
        leaderboardRank !== null ? `Immortal #${leaderboardRank}` : 'Immortal',
      roman: leaderboardRank !== null ? `#${leaderboardRank}` : 'IMM',
      range: '5,620+ MMR',
      color: bracket.color,
      medalIconUrl: `${OPENDOTA_RANK_ASSET_BASE}/${iconVariant}`,
      starIconUrl: null,
    }
  }

  const star = Math.max(1, Math.min(5, rawStar || 1))
  const starRange = bracket.stars ? bracket.stars[star - 1] : ''

  return {
    tier,
    star,
    label: `${bracket.name} ${ROMAN_STARS[star]}`,
    roman: ROMAN_STARS[star],
    range: `${starRange} MMR`,
    color: bracket.color,
    medalIconUrl: `${OPENDOTA_RANK_ASSET_BASE}/rank_icon_${tier}.png`,
    starIconUrl: `${OPENDOTA_RANK_ASSET_BASE}/rank_star_${star}.png`,
  }
}
