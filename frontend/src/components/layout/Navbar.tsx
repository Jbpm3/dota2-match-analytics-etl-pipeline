function Navbar() {
  return (
    <nav className="navbar" aria-label="Main navigation">
      <a href="#overview" className="navbar-link active" aria-current="page">
        Overview
      </a>
      <a href="#heroes" className="navbar-link">
        Heroes
      </a>
      <a href="#matches" className="navbar-link">
        Matches
      </a>
      <a href="#insights" className="navbar-link">
        Insights
      </a>
    </nav>
  )
}

export default Navbar
