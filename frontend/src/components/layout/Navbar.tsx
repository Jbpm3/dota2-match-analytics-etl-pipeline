function Navbar() {
  return (
    <nav className="navbar" aria-label="Main navigation">
      <a href="#overview" className="navbar-link active" aria-current="page">
        Overview
      </a>
      <span
        className="navbar-link navbar-link-disabled"
        aria-disabled="true"
        title="Planned for Phase 4"
      >
        Heroes
      </span>
      <span
        className="navbar-link navbar-link-disabled"
        aria-disabled="true"
        title="Planned for Phase 4"
      >
        Matches
      </span>
      <span
        className="navbar-link navbar-link-disabled"
        aria-disabled="true"
        title="Planned for Phase 4"
      >
        Insights
      </span>
    </nav>
  )
}

export default Navbar
