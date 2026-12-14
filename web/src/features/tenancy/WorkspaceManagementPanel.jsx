import { useState } from 'react'
import {
  createWorkspace,
  deactivateWorkspace,
} from './tenantService'
import { useTenant } from './useTenant'

function roleLabel(role) {
  if (!role) return 'Unknown'

  return role.charAt(0).toUpperCase() + role.slice(1)
}

export default function WorkspaceManagementPanel() {
  const {
    organization,
    membership,
    workspaces = [],
    activeWorkspace,
    refreshTenant,
    setActiveWorkspace,
  } = useTenant()

  const role = membership?.role || ''
  const canManage = role === 'owner' || role === 'admin'

  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [creating, setCreating] = useState(false)
  const [deactivatingId, setDeactivatingId] = useState(null)
  const [errorMessage, setErrorMessage] = useState('')
  const [successMessage, setSuccessMessage] = useState('')


  async function handleCreateWorkspace(event) {
    event.preventDefault()

    if (
      !canManage ||
      creating ||
      !organization?.id
    ) {
      return
    }

    const normalizedName = name.trim()
    const normalizedCode = code.trim()

    setErrorMessage('')
    setSuccessMessage('')

    if (
      normalizedName.length < 2 ||
      normalizedName.length > 120
    ) {
      setErrorMessage(
        'Workspace name must be between 2 and 120 characters.',
      )
      return
    }

    if (normalizedCode.length > 40) {
      setErrorMessage(
        'Workspace code must be 40 characters or fewer.',
      )
      return
    }

    setCreating(true)

    try {
      const created = await createWorkspace({
        organizationId: organization.id,
        name: normalizedName,
        code: normalizedCode,
      })

      if (!created?.workspace_id) {
        throw new Error(
          'Workspace was created but no workspace identifier was returned.',
        )
      }

      setName('')
      setCode('')

      setSuccessMessage(
        `${created.workspace_name || normalizedName} created successfully.`,
      )

      refreshTenant(created.workspace_id)
    } catch (error) {
      setErrorMessage(
        error?.message ||
          'Workspace could not be created.',
      )
    } finally {
      setCreating(false)
    }
  }

  async function handleDeactivateWorkspace(workspace) {
    if (
      !canManage ||
      deactivatingId ||
      !workspace?.id ||
      workspace.id === activeWorkspace?.id
    ) {
      return
    }

    const confirmed = window.confirm(
      `Deactivate "${workspace.name}"? ` +
        'Historical records will be retained, but the workspace ' +
        'will no longer be available for active operations.',
    )

    if (!confirmed) return

    setErrorMessage('')
    setSuccessMessage('')
    setDeactivatingId(workspace.id)

    try {
      await deactivateWorkspace(workspace.id)

      refreshTenant(activeWorkspace?.id ?? null)
    } catch (error) {
      setErrorMessage(
        error?.message ||
          'Workspace could not be deactivated.',
      )
    } finally {
      setDeactivatingId(null)
    }
  }

  return (
    <section className="settings-panel workspace-management-panel">
      <div className="handover-section-heading">
        <div>
          <p className="eyebrow">
            WORKSPACE MANAGEMENT
          </p>
          <h2>Sites & Workspaces</h2>
          <p>
            Manage operational workspaces inside the current
            organization. Each workspace keeps its own operational
            records and configuration.
          </p>
        </div>

        <span>
          {workspaces.length}{' '}
          {workspaces.length === 1
            ? 'workspace'
            : 'workspaces'}
        </span>
      </div>

      <div
        className="workspace-management-summary"
        aria-label="Workspace management summary"
      >
        <article>
          <span>Organization</span>
          <strong>
            {organization?.name || 'Organization'}
          </strong>
        </article>

        <article>
          <span>Active workspace</span>
          <strong>
            {activeWorkspace?.name || 'None'}
          </strong>
        </article>

        <article>
          <span>Workspace access</span>
          <strong>
            {canManage ? 'Manage' : 'Read only'}
          </strong>
        </article>

        <article>
          <span>Your role</span>
          <strong>{roleLabel(role)}</strong>
        </article>
      </div>

      {canManage ? (
        <section className="workspace-management-section">
          <div className="team-section-copy">
            <p className="eyebrow">ADD WORKSPACE</p>
            <h3>Create another workspace</h3>
            <p>
              Add another site, project, plant, or operational
              workspace under this organization.
            </p>
          </div>

          <form
            className="settings-form workspace-create-form"
            onSubmit={handleCreateWorkspace}
          >
            <div className="settings-form-grid two">
              <label>
                <span>Workspace name</span>
                <input
                  type="text"
                  value={name}
                  onChange={(event) =>
                    setName(event.target.value)
                  }
                  minLength={2}
                  maxLength={120}
                  placeholder="Example: SITE PT. ABC"
                  disabled={creating}
                  required
                />
              </label>

              <label>
                <span>Workspace code</span>
                <input
                  type="text"
                  value={code}
                  onChange={(event) =>
                    setCode(
                      event.target.value.toUpperCase(),
                    )
                  }
                  maxLength={40}
                  placeholder="Example: ABC"
                  disabled={creating}
                />
              </label>
            </div>

            <p className="workspace-code-note">
              Workspace code is optional but should be short and
              unique inside the organization.
            </p>

            {errorMessage && (
              <div
                className="settings-message error"
                role="alert"
              >
                {errorMessage}
              </div>
            )}

            {successMessage && (
              <div
                className="settings-message success"
                role="status"
              >
                {successMessage}
              </div>
            )}

            <div className="settings-actions">
              <button
                className="primary-button"
                type="submit"
                disabled={
                  creating ||
                  name.trim().length < 2
                }
              >
                {creating
                  ? 'Creating workspace...'
                  : 'Add workspace'}
              </button>
            </div>
          </form>
        </section>
      ) : (
        <div className="settings-readonly-banner">
          <strong>Read-only workspace access</strong>
          <span>
            Only Owner and Admin roles can create additional
            workspaces.
          </span>
        </div>
      )}

      <section className="workspace-management-section">
        <div className="team-section-copy">
          <p className="eyebrow">ACTIVE WORKSPACES</p>
          <h3>Organization workspaces</h3>
          <p>
            Select a workspace from the application selector to
            change operational context.
          </p>
        </div>

        <div className="workspace-management-list">
          {workspaces.map((workspace) => {
            const isCurrent =
              workspace.id === activeWorkspace?.id

            return (
              <article
                className="workspace-management-row"
                key={workspace.id}
              >
                <div className="workspace-management-identity">
                  <strong>{workspace.name}</strong>

                  <span>
                    {workspace.code
                      ? `Code: ${workspace.code}`
                      : 'No workspace code'}
                  </span>
                </div>

                <div className="workspace-management-state">
                  {isCurrent ? (
                    <div className="workspace-management-controls">
                      <strong>Active</strong>

                      {canManage && (
                        <span className="workspace-active-note">
                          Switch away before deactivating
                        </span>
                      )}
                    </div>
                  ) : (
                    <div className="workspace-management-controls">
                      <button
                        className="secondary-button"
                        type="button"
                        onClick={() =>
                          setActiveWorkspace(
                            workspace.id,
                          )
                        }
                        disabled={
                          deactivatingId === workspace.id
                        }
                      >
                        Switch
                      </button>

                      {canManage && (
                        <button
                          className="secondary-button workspace-deactivate-button"
                          type="button"
                          onClick={() =>
                            handleDeactivateWorkspace(
                              workspace,
                            )
                          }
                          disabled={Boolean(deactivatingId)}
                        >
                          {deactivatingId === workspace.id
                            ? 'Deactivating...'
                            : 'Deactivate'}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      </section>
    </section>
  )
}