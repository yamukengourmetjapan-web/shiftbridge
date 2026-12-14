import { useState } from 'react'
import { bootstrapOrganization } from './tenantService'

export default function OnboardingForm({ onComplete }) {
  const [organizationName, setOrganizationName] = useState('')
  const [workspaceName, setWorkspaceName] = useState('')
  const [workspaceCode, setWorkspaceCode] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')

  const handleSubmit = async (event) => {
    event.preventDefault()
    setSubmitting(true)
    setErrorMessage('')

    try {
      await bootstrapOrganization({
        organizationName,
        workspaceName,
        workspaceCode,
      })
      onComplete()
    } catch (error) {
      setErrorMessage(error?.message || 'Organization onboarding failed.')
      setSubmitting(false)
    }
  }

  return (
    <section className="onboarding-card">
      <p className="eyebrow">WORKSPACE SETUP</p>
      <h2>Create your first operational workspace</h2>
      <p className="muted">
        This single controlled action creates the organization, your owner
        membership, and the first workspace atomically.
      </p>

      <form className="onboarding-form" onSubmit={handleSubmit}>
        <label>
          Organization / company name
          <input
            type="text"
            value={organizationName}
            onChange={(event) => setOrganizationName(event.target.value)}
            minLength={2}
            maxLength={120}
            placeholder="Example: Example Operations"
            required
          />
        </label>

        <label>
          First workspace / site
          <input
            type="text"
            value={workspaceName}
            onChange={(event) => setWorkspaceName(event.target.value)}
            minLength={2}
            maxLength={120}
            placeholder="Example: North Site"
            required
          />
        </label>

        <label>
          Workspace code <span className="optional-label">optional</span>
          <input
            type="text"
            value={workspaceCode}
            onChange={(event) => setWorkspaceCode(event.target.value)}
            maxLength={40}
            placeholder="Example: NORTH"
          />
        </label>

        {errorMessage && <div className="alert error">{errorMessage}</div>}

        <button type="submit" className="primary-button" disabled={submitting}>
          {submitting ? 'Creating secure workspace...' : 'Create organization & workspace'}
        </button>
      </form>

      <div className="security-note dark-note onboarding-security-note">
        <strong>Controlled database onboarding</strong>
        <span>
          The browser still has no direct INSERT privilege on tenant tables.
          Creation is allowed only through the authenticated bootstrap RPC.
        </span>
      </div>
    </section>
  )
}
