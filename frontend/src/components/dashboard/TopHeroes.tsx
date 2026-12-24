import type { HeroStat } from '../../types/player'
import HeroRow from './HeroRow'

type TopHeroesProps = {
  heroes: HeroStat[]
  weeklyMatches: number
  weeklyWinRate: number
  bestHeroName: string | null
  loading: boolean
}

function TopHeroes({
  heroes,
  weeklyMatches,
  weeklyWinRate,
  bestHeroName,
  loading,
}: TopHeroesProps) {
  const maxMatches = heroes.reduce(
    (highest, hero) => Math.max(highest, hero.matches_played),
    0,
  )
  const weeklyTone = weeklyWinRate >= 50 ? 'tone-win' : 'tone-loss'

  return (
    <section className="section-block" aria-label="Weekly top heroes">
      <div className="section-bar">
        <div className="section-bar-left">
          <h2>Top heroes</h2>
          <span className="section-scope">Last 7 days</span>
        </div>

        <div className="weekly-pulse mono-num">
          {weeklyMatches > 0 ? (
            <>
              <span>
                <strong>{weeklyMatches}g</strong> (
                <strong className={weeklyTone}>
                  {weeklyWinRate.toFixed(1)}%
                </strong>
                )
              </span>
              {bestHeroName && (
                <span>
                  Best:{' '}
                  <strong style={{ color: 'var(--color-gold)' }}>
                    {bestHeroName}
                  </strong>
                </span>
              )}
            </>
          ) : (
            <span>No games in last 7 days</span>
          )}
        </div>
      </div>

      <div className="surface-flat table-surface">
        {loading ? (
          <div className="hero-skeleton-list" aria-live="polite">
            {[1, 2, 3, 4].map((row) => (
              <span
                key={row}
                className="skeleton-line"
                style={{ width: '100%', height: 32, marginTop: 0 }}
              />
            ))}
          </div>
        ) : heroes.length === 0 ? (
          <div className="empty-panel-state">
            <p>No heroes recorded in the last 7 days.</p>
            <span>Play a match or switch the mode filter above.</span>
          </div>
        ) : (
          <div className="table-scroll">
            <table className="heroes-table">
              <thead>
                <tr>
                  <th>Hero</th>
                  <th className="col-matches">Matches</th>
                  <th className="col-winrate">Win %</th>
                  <th className="col-record">Record</th>
                </tr>
              </thead>
              <tbody>
                {heroes.map((hero) => (
                  <HeroRow
                    key={hero.hero_id}
                    hero={hero}
                    maxMatches={maxMatches}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  )
}

export default TopHeroes
