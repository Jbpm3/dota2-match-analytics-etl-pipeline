import type { BestHero } from '../types/player'

type BestHeroCardProps = {
  hero: BestHero | null
}

function BestHeroCard({ hero }: BestHeroCardProps) {
  return (
    <section className="best-hero-card">
      <div className="best-hero-heading">
        <div>
          <p className="eyebrow">WEEKLY HIGHLIGHT</p>
          <h2>Best hero this week</h2>
        </div>
        <span className="highlight-mark" aria-hidden="true">✦</span>
      </div>

      {hero ? (
        <div className="best-hero-content">
          {hero.hero_image ? (
            <img
              src={hero.hero_image}
              alt={`${hero.hero_name} portrait`}
              className="hero-portrait"
              loading="lazy"
            />
          ) : (
            <div className="hero-portrait hero-image-fallback" aria-hidden="true">
              {hero.hero_name.slice(0, 1)}
            </div>
          )}

          <div className="best-hero-info">
            <span className="hero-kicker">TOP PERFORMER</span>
            <h3>{hero.hero_name}</h3>
            <div className="hero-win-rate">
              <strong>{hero.win_rate.toFixed(2)}%</strong>
              <span>WIN RATE</span>
            </div>
            <div className="hero-record">
              <span>{hero.wins}W</span>
              <span>{hero.matches_played - hero.wins}L</span>
              <span>{hero.matches_played} MATCHES</span>
            </div>
          </div>
        </div>
      ) : (
        <div className="empty-hero-state">
          <span className="empty-hero-icon" aria-hidden="true">?</span>
          <div>
            <h3>No weekly standout yet</h3>
            <p>There isn't enough qualifying hero data in this week's matches.</p>
          </div>
        </div>
      )}
    </section>
  )
}

export default BestHeroCard
