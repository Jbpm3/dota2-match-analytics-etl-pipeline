import { useState } from 'react'
import type { BestHero } from '../../types/player'

type BestHeroCardProps = {
  hero: BestHero | null
}

function BestHeroCard({ hero }: BestHeroCardProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const showImage = Boolean(hero?.hero_image && failedSrc !== hero.hero_image)
  const winTone = hero && hero.win_rate >= 50 ? 'win' : 'loss'

  return (
    <section className="panel best-hero-card">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">Weekly highlight</p>
          <h2>Best hero this week</h2>
        </div>
      </div>

      {hero ? (
        <div className="best-hero-content">
          {showImage && hero.hero_image ? (
            <img
              src={hero.hero_image}
              alt={`${hero.hero_name} portrait`}
              className="hero-portrait"
              loading="lazy"
              onError={() => setFailedSrc(hero.hero_image)}
            />
          ) : (
            <div className="hero-portrait hero-image-fallback" aria-hidden="true">
              {hero.hero_name.slice(0, 1)}
            </div>
          )}

          <div className="best-hero-info">
            <span className="hero-kicker">Highest weekly win rate</span>
            <h3>{hero.hero_name}</h3>
            <div className={`hero-win-rate hero-win-rate-${winTone}`}>
              <strong>{hero.win_rate.toFixed(2)}%</strong>
              <span>Win rate</span>
            </div>
            <div className="hero-record">
              <span className="record-win">{hero.wins}W</span>
              <span className="record-loss">{hero.matches_played - hero.wins}L</span>
              <span>{hero.matches_played} games</span>
            </div>
          </div>
        </div>
      ) : (
        <div className="empty-hero-state">
          <span className="empty-hero-icon" aria-hidden="true">?</span>
          <div>
            <h3>No weekly standout yet</h3>
            <p>Play at least 3 matches on one hero in the last 7 days to qualify.</p>
          </div>
        </div>
      )}
    </section>
  )
}

export default BestHeroCard
