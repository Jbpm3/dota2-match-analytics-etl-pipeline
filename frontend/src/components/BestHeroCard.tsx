
import type { BestHero } from '../types/player'

type BestHeroCardProps = {
  hero: BestHero | null
}

function BestHeroCard({ hero }: BestHeroCardProps) {
  if (!hero) {
    return (
      <div className="best-hero-card">
        <h2>Best Hero of the Week</h2>
        <p>No qualified hero this week.</p>
      </div>
    )
  }

  return (
    <div className="best-hero-card">
      <h2>Best Hero of the Week</h2>

      <div className="best-hero-content">
        {hero.hero_image && (
          <img
            src={hero.hero_image}
            alt={hero.hero_name}
            className="hero-portrait"
          />
        )}

        <div className="best-hero-info">
          <h3>{hero.hero_name}</h3>
          <p>Matches Played: {hero.matches_played}</p>
          <p>Wins: {hero.wins}</p>
          <p>Win Rate: {hero.win_rate}%</p>
        </div>
      </div>
    </div>
  )
}

export default BestHeroCard
