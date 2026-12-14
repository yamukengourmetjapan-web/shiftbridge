import { Link, NavLink, Outlet } from 'react-router-dom'
import { PUBLIC_BRAND } from '../../config/brand'
import './public.css'

const navItems = [
  ['Software', '/shift-handover-software'],
  ['Mining', '/industries/mining'],
  ['Manufacturing', '/industries/manufacturing'],
  ['Template', '/templates/shift-handover-template'],
  ['Guide', '/guides/shift-handover-best-practices'],
  ['Free tool', '/tools/shift-handover-readiness-score'],
]

function PublicLayout() {
  return (
    <div className="public-site">
      <header className="public-header">
        <div className="public-header-inner">
          <Link className="public-brand" to="/" aria-label={`${PUBLIC_BRAND.name} home`}>
            <span className="public-brand-mark" aria-hidden="true">
              {PUBLIC_BRAND.monogram}
            </span>

            <span>
              <strong>{PUBLIC_BRAND.name}</strong>
              <small>{PUBLIC_BRAND.shortDescriptor}</small>
            </span>
          </Link>

          <nav className="public-nav" aria-label="Primary navigation">
            {navItems.map(([label, path]) => (
              <NavLink key={path} to={path}>
                {label}
              </NavLink>
            ))}
          </nav>

          <Link className="public-app-link" to="/login">
            Sign in
          </Link>
        </div>
      </header>

      <main>
        <Outlet />
      </main>

      <footer className="public-footer">
        <div className="public-footer-grid">
          <div>
            <strong>{PUBLIC_BRAND.name}</strong>
            <p>
              Structured shift handovers, open-action continuity, safety and
              equipment context, reporting, and multi-workspace visibility.
            </p>
          </div>

          <div>
            <span className="public-footer-heading">Product</span>
            <Link to="/shift-handover-software">Shift handover software</Link>
            <Link to="/industries/mining">Mining operations</Link>
            <Link to="/industries/manufacturing">
              Manufacturing operations
            </Link>
            <Link to="/security">Security</Link>
          </div>

          <div>
            <span className="public-footer-heading">Free resources</span>
            <Link to="/templates/shift-handover-template">
              Shift handover template
            </Link>
            <Link to="/guides/shift-handover-best-practices">
              Handover best practices
            </Link>
            <Link to="/guides/excel-vs-digital-shift-handover">
              Excel vs digital handover
            </Link>
            <Link to="/tools/shift-handover-readiness-score">
              Handover readiness score
            </Link>
          </div>

          <div>
            <span className="public-footer-heading">Company</span>
            <Link to="/about">About</Link>
            <Link to="/login">Sign in</Link>
          </div>
        </div>

        <div className="public-footer-bottom">
          <span>
            Structured operational continuity for shift-based industrial teams.
          </span>
        </div>
      </footer>
    </div>
  )
}

export default PublicLayout