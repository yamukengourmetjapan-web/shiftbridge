import { useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import MembershipEntryGate from '../team/MembershipEntryGate'
import WorkspaceSelector from '../tenancy/WorkspaceSelector'
import { useTenant } from '../tenancy/useTenant'
import { operationalNavigation } from './navigation'

export default function OperationalShell() {
  const { profile, signOut, user } = useAuth()
  const tenant = useTenant()
  const [signingOut, setSigningOut] = useState(false)
  const [signOutError, setSignOutError] = useState('')

  const handleSignOut = async () => {
    setSigningOut(true)
    setSignOutError('')

    const { error } = await signOut()

    if (error) {
      setSignOutError(error.message)
      setSigningOut(false)
    }
  }

  const displayName =
    profile?.display_name || user?.email || 'Authenticated user'

  return (
    <main className="operational-app">
      <aside className="app-sidebar">
        <div className="sidebar-brand">
          <p className="eyebrow">SHIFTBRIDGE WEB</p>
          <strong>Operations</strong>
          <span>Digital shift handover</span>
        </div>

        {tenant.status === 'ready' && (
          <section className="sidebar-context">
            <div className="sidebar-context-heading">
              <span>Organization</span>
              <strong>{tenant.organization.name}</strong>
            </div>

            <WorkspaceSelector />
          </section>
        )}

        {tenant.status === 'ready' && tenant.activeWorkspace && (
          <nav className="sidebar-navigation" aria-label="Primary navigation">
            {operationalNavigation.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  isActive ? 'sidebar-link active' : 'sidebar-link'
                }
              >
                <span className="sidebar-link-mark" aria-hidden="true">
                  {item.shortLabel}
                </span>

                <span>
                  <strong>{item.label}</strong>
                  <small>{item.description}</small>
                </span>
              </NavLink>
            ))}
          </nav>
        )}

        <div className="sidebar-footer">
          <div className="sidebar-user">
            <span>Signed in as</span>
            <strong>{displayName}</strong>
          </div>

          {signOutError && <div className="alert error">{signOutError}</div>}

          <button
            type="button"
            className="secondary-button sidebar-signout"
            onClick={handleSignOut}
            disabled={signingOut}
          >
            {signingOut ? 'Signing out...' : 'Sign out'}
          </button>
        </div>
      </aside>

      <section className="operational-main">
        <header className="operational-topbar">
          <div>
            <span>Active context</span>
            <strong>
              {tenant.status === 'ready' && tenant.activeWorkspace
                ? `${tenant.organization.name} / ${tenant.activeWorkspace.name}`
                : 'Secure tenant context'}
            </strong>
          </div>

          {tenant.status === 'ready' && !tenant.activeWorkspace && (
            <span className="context-valid-badge">
              Workspace required
            </span>
          )}
        </header>

        <div className="operational-content">
          {tenant.status === 'loading' && (
            <section className="shell-state-card" aria-live="polite">
              <span className="spinner" aria-hidden="true" />
              <div>
                <strong>Loading tenant context</strong>
                <p>Validating organization membership and workspaces through RLS.</p>
              </div>
            </section>
          )}

          {tenant.status === 'error' && (
            <section className="shell-state-card shell-state-error">
              <div>
                <strong>Tenant context could not be loaded.</strong>
                <p>{tenant.message}</p>
              </div>

              <button
                type="button"
                className="secondary-button"
                onClick={tenant.refreshTenant}
              >
                Retry tenant load
              </button>
            </section>
          )}

          {tenant.status === 'needs_onboarding' && (
            <MembershipEntryGate
              onComplete={tenant.refreshTenant}
            />
          )}

          {tenant.status === 'ready' && !tenant.activeWorkspace && (
            <section className="shell-state-card">
              <div>
                <strong>An active workspace is required.</strong>
                <p>
                  Operational modules remain unavailable until an RLS-visible
                  workspace can be selected.
                </p>
              </div>
            </section>
          )}

          {tenant.status === 'ready' && tenant.activeWorkspace && <Outlet />}
        </div>
      </section>
    </main>
  )
}
