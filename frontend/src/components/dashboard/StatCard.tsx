type StatCardTone = 'neutral' | 'win' | 'loss' | 'gold'

type StatCardProps = {
  title: string
  value: string | number
  description: string
  progress?: number
  tone?: StatCardTone
}

function StatCard({
  title,
  value,
  description,
  progress,
  tone = 'neutral',
}: StatCardProps) {
  const hasProgress = typeof progress === 'number' && Number.isFinite(progress)
  const progressValue = hasProgress
    ? Math.min(100, Math.max(0, progress))
    : 0

  return (
    <article className={`stat-card stat-card-${tone}`}>
      <p className="stat-label">{title}</p>
      <p className="stat-value">{value}</p>
      <p className="stat-description">{description}</p>

      {hasProgress && (
        <div
          className="progress-track"
          role="progressbar"
          aria-label={title}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progressValue)}
        >
          <span style={{ width: `${progressValue}%` }} />
        </div>
      )}
    </article>
  )
}

export default StatCard
