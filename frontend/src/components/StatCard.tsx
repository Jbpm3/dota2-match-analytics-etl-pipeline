type StatCardProps = {
  title: string
  value: string | number
  description: string
  icon: string
  progress?: number
  accent?: 'gold' | 'red' | 'neutral'
}

function StatCard({
  title,
  value,
  description,
  icon,
  progress,
  accent = 'neutral',
}: StatCardProps) {
  const hasProgress = typeof progress === 'number' && Number.isFinite(progress)
  const progressValue = hasProgress
    ? Math.min(100, Math.max(0, progress))
    : 0

  return (
    <article className={`stat-card stat-card-${accent}`}>
      <div className="stat-card-topline">
        <span className="stat-icon" aria-hidden="true">{icon}</span>
        <span className="stat-label">{title}</span>
      </div>

      <p className="stat-value">{value}</p>
      <p className="stat-description">{description}</p>

      {hasProgress && (
        <div
          className="progress-track"
          role="progressbar"
          aria-label={title}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progressValue}
        >
          <span style={{ width: `${progressValue}%` }} />
        </div>
      )}
    </article>
  )
}

export default StatCard
