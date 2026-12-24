import type { AppTab } from '../../types/player'

type NavbarProps = {
  activeTab: AppTab
  onTabChange: (tab: AppTab) => void
}

function Navbar({ activeTab, onTabChange }: NavbarProps) {
  return (
    <nav className="navbar" aria-label="Main navigation">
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
      <span
        className="navbar-link navbar-link-disabled"
        aria-disabled="true"
        title="Upcoming in Phase 4"
      >
        Matches
      </span>
      <span
        className="navbar-link navbar-link-disabled"
        aria-disabled="true"
        title="Upcoming in Phase 4"
      >
        Insights
      </span>
    </nav>
  )
}

export default Navbar
