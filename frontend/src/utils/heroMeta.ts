import type {
  AttributeFilter,
  HeroSortMetric,
  HeroWindowFilter,
} from '../types/player'

export const HERO_SORT_OPTIONS: readonly {
  value: HeroSortMetric
  label: string
}[] = [
  { value: 'matches', label: 'Sort: Matches played' },
  { value: 'win_rate', label: 'Sort: Win rate' },
  { value: 'net_wins', label: 'Sort: Net wins (+/−)' },
  { value: 'kda', label: 'Sort: Avg KDA' },
  { value: 'kills', label: 'Sort: Avg kills' },
  { value: 'low_deaths', label: 'Sort: Fewest deaths' },
  { value: 'recent', label: 'Sort: Recently played' },
]

export const PRESET_HERO_WINDOWS = [7, 14, 30, 90] as const

export const PRESET_INSIGHTS_WINDOWS = [7, 30, 90, 180, 365] as const

export function isHeroSortMetric(value: string | null): value is HeroSortMetric {
  return HERO_SORT_OPTIONS.some((option) => option.value === value)
}

export function getWindowSelectValue(
  filter: HeroWindowFilter,
  customOpen: boolean,
  presets: readonly number[] = PRESET_HERO_WINDOWS,
): string {
  if (customOpen) return 'custom'
  if (filter.kind === 'all') return 'all'
  if (presets.some((days) => days === filter.days)) {
    return String(filter.days)
  }
  return 'custom'
}

export function formatWindowLabel(filter: HeroWindowFilter): string {
  if (filter.kind === 'all') return 'All stored'
  return `Last ${filter.days} ${filter.days === 1 ? 'day' : 'days'}`
}

export function getHeroAbbr(name: string): string {
  const cleaned = name.replace(/[^a-zA-Z0-9\s]/g, '').trim()
  if (!cleaned) return '??'
  const parts = cleaned.split(/\s+/)
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
  }
  return cleaned.slice(0, 3).toUpperCase()
}

export function getAttributeMeta(primaryAttr: string | null): {
  code: string
  filterKey: Exclude<AttributeFilter, 'all'> | null
  label: string
  color: string
} {
  switch (primaryAttr) {
    case 'str':
      return {
        code: 'STR',
        filterKey: 'str',
        label: 'Strength',
        color: 'var(--color-strength)',
      }
    case 'agi':
      return {
        code: 'AGI',
        filterKey: 'agi',
        label: 'Agility',
        color: 'var(--color-agility)',
      }
    case 'int':
      return {
        code: 'INT',
        filterKey: 'int',
        label: 'Intelligence',
        color: 'var(--color-intelligence)',
      }
    case 'all':
      return {
        code: 'UNI',
        filterKey: 'uni',
        label: 'Universal',
        color: 'var(--color-universal)',
      }
    default:
      return {
        code: '—',
        filterKey: null,
        label: 'Hero',
        color: 'var(--color-muted)',
      }
  }
}

export function formatShortDate(iso: string | null): string {
  if (!iso) return '—'
  const parsed = new Date(iso)
  if (Number.isNaN(parsed.getTime())) return '—'
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
  }).format(parsed)
}

export function parseCustomDaysInput(
  raw: string,
): { days: number } | { error: string } {
  const match = raw.trim().match(/^(\d{1,3})\s*(d|days?)?$/i)
  if (!match) {
    return { error: 'Enter a number of days from 1 to 365 (e.g. 45).' }
  }
  const parsed = Number(match[1])
  if (parsed < 1 || parsed > 365) {
    return { error: 'Custom window must be between 1 and 365 days.' }
  }
  return { days: parsed }
}
