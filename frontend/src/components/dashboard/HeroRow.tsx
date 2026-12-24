import { useState } from 'react'
import type { HeroStat } from '../../types/player'

type HeroRowProps = {
  hero: HeroStat
  maxMatches: number
}

type AttributeMeta = {
  code: string
  label: string
  color: string
}

function getAttributeMeta(primaryAttr: string | null): AttributeMeta {
  switch (primaryAttr) {
    case 'str':
      return { code: 'STR', label: 'Strength', color: 'var(--color-strength)' }
    case 'agi':
      return { code: 'AGI', label: 'Agility', color: 'var(--color-agility)' }
    case 'int':
      return {
        code: 'INT',
        label: 'Intelligence',
        color: 'var(--color-intelligence)',
      }
    case 'all':
      return { code: 'UNI', label: 'Universal', color: 'var(--color-universal)' }
    default:
      return { code: '—', label: 'Hero', color: 'var(--color-muted)' }
  }
}

function getHeroAbbr(name: string): string {
  const cleaned = name.replace(/[^a-zA-Z0-9\s]/g, '').trim()
  if (!cleaned) return '??'
  const parts = cleaned.split(/\s+/)
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
  }
  return cleaned.slice(0, 3).toUpperCase()
}

function HeroRow({ hero, maxMatches }: HeroRowProps) {
  const [failedImgUrl, setFailedImgUrl] = useState<string | null>(null)
  const attr = getAttributeMeta(hero.primary_attr)
  const isPositive = hero.win_rate >= 50
  const toneClass = isPositive ? 'win' : 'loss'
  const showImage =
    hero.hero_image !== null && failedImgUrl !== hero.hero_image
  const matchBarWidth =
    maxMatches > 0 ? Math.max(6, (hero.matches_played / maxMatches) * 100) : 0
  const wrBarWidth = Math.min(100, Math.max(hero.win_rate === 0 ? 5 : hero.win_rate, 0))

  return (
    <tr className="hero-table-row">
      <td className="hero-cell-name">
        <div className="hero-identity">
          <div
            className="hero-row-portrait"
            title={`${hero.hero_name} (${attr.label})`}
          >
            <span
              className="hero-attr-strip"
              style={{ backgroundColor: attr.color }}
              aria-hidden="true"
            />
            {showImage && hero.hero_image ? (
              <img
                src={hero.hero_image}
                alt={hero.hero_name}
                width={46}
                height={26}
                loading="lazy"
                onError={() => setFailedImgUrl(hero.hero_image)}
              />
            ) : (
              <span
                className="hero-row-abbr mono-num"
                style={{ color: attr.color }}
              >
                {getHeroAbbr(hero.hero_name)}
              </span>
            )}
          </div>

          <div className="hero-name-stack">
            <span className="hero-row-name">{hero.hero_name}</span>
            <span className="hero-row-sub mono-num">
              <span style={{ color: attr.color }}>{attr.code}</span>
              {!hero.qualified && (
                <span className="low-sample-note">(&lt;3g)</span>
              )}
            </span>
          </div>
        </div>
      </td>

      <td className="hero-cell-metric mono-num">
        <div>{hero.matches_played}</div>
        <div className="micro-bar-track" aria-hidden="true">
          <span
            className="micro-bar-fill ember"
            style={{ width: `${matchBarWidth}%` }}
          />
        </div>
      </td>

      <td className="hero-cell-metric mono-num">
        <div className={`hero-wr-num ${toneClass}`}>
          {hero.win_rate.toFixed(1)}%
        </div>
        <div
          className="micro-bar-track"
          role="progressbar"
          aria-label={`${hero.hero_name} win rate`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(hero.win_rate)}
        >
          <span
            className={`micro-bar-fill ${toneClass}`}
            style={{ width: `${wrBarWidth}%` }}
          />
        </div>
      </td>

      <td className="hero-cell-record mono-num">
        <span className="tone-win">{hero.wins}</span>
        <span className="record-sep">-</span>
        <span className="tone-loss">{hero.losses}</span>
      </td>
    </tr>
  )
}

export default HeroRow
