import type { AppTab } from '../../types/player'

type NavbarProps = {
  activeTab: AppTab
  onTabChange: (tab: AppTab) => void
  onGoHome: () => void
}

function Navbar({ activeTab, onTabChange, onGoHome }: NavbarProps) {
  return (
    <nav className="navbar" aria-label="Main navigation">
      <button type="button" className="navbar-link" onClick={onGoHome}>
        Home
      </button>
      <button
        type="button"
        className={`navbar-link${activeTab === 'overview' ? ' active' : ''}`}
        aria-current={activeTab === 'overview' ? 'page' : undefined}
        onClick={() => onTabChange('overview')}
      >
        Overview
      </button>
      <button
        type="button"
        className={`navbar-link${activeTab === 'heroes' ? ' active' : ''}`}
        aria-current={activeTab === 'heroes' ? 'page' : undefined}
        onClick={() => onTabChange('heroes')}
      >
        Heroes
      </button>
      <button
        type="button"
        className={`navbar-link${activeTab === 'matches' ? ' active' : ''}`}
        aria-current={activeTab === 'matches' ? 'page' : undefined}
        onClick={() => onTabChange('matches')}
      >
        Matches
      </button>
      <button
        type="button"
        className={`navbar-link${activeTab === 'insights' ? ' active' : ''}`}
        aria-current={activeTab === 'insights' ? 'page' : undefined}
        onClick={() => onTabChange('insights')}
      >
        Insights
      </button>
    </nav>
  )
}

export default Navbar
