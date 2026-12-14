import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react'
import { useAuth } from '../auth/AuthContext'
import { useTenant } from '../tenancy/useTenant'
import {
  createOrganizationInvitation,
  listOrganizationInvitations,
  listOrganizationTeam,
  removeOrganizationMember,
  revokeOrganizationInvitation,
  updateOrganizationMemberRole,
} from './teamService'

function roleLabel(role) {
  if (!role) return 'Unknown'

  return role.charAt(0).toUpperCase() + role.slice(1)
}

function formatDate(value) {
  if (!value) return '-'

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
  }).format(new Date(value))
}

export default function TeamAccessPanel() {
  const tenant = useTenant()
  const { user } = useAuth()

  const organizationId =
    tenant.organization?.id

  const actorRole =
    tenant.membership?.role || ''

  const canManage =
    actorRole === 'owner' ||
    actorRole === 'admin'

  const [team, setTeam] = useState([])
  const [invitations, setInvitations] = useState([])
  const [loading, setLoading] = useState(true)
  const [busyKey, setBusyKey] = useState('')
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteRole, setInviteRole] = useState('member')
  const [errorMessage, setErrorMessage] = useState('')
  const [successMessage, setSuccessMessage] = useState('')

  const load = useCallback(async () => {
    if (!organizationId || !canManage) {
      setLoading(false)
      return
    }

    setLoading(true)
    setErrorMessage('')

    try {
      const [
        nextTeam,
        nextInvitations,
      ] = await Promise.all([
        listOrganizationTeam(organizationId),
        listOrganizationInvitations(
          organizationId,
        ),
      ])

      setTeam(nextTeam)
      setInvitations(nextInvitations)
    } catch (error) {
      setErrorMessage(
        error?.message ||
          'Team access information could not be loaded.',
      )
    } finally {
      setLoading(false)
    }
  }, [canManage, organizationId])

  useEffect(() => {
    load()
  }, [load])

  const ownerCount = useMemo(
    () =>
      team.filter(
        (member) => member.role === 'owner',
      ).length,
    [team],
  )

  const pendingInvitations = useMemo(
    () =>
      invitations.filter(
        (invitation) =>
          invitation.status === 'pending',
      ),
    [invitations],
  )

  const invitationRoles =
    actorRole === 'owner'
      ? ['admin', 'member', 'viewer']
      : ['member', 'viewer']

  function memberRoleOptions(member) {
    if (actorRole === 'owner') {
      return [
        'owner',
        'admin',
        'member',
        'viewer',
      ]
    }

    if (
      actorRole === 'admin' &&
      ['member', 'viewer'].includes(
        member.role,
      )
    ) {
      return ['member', 'viewer']
    }

    return [member.role]
  }

  function memberRoleLocked(member) {
    if (member.user_id === user?.id) {
      return true
    }

    if (
      member.role === 'owner' &&
      ownerCount <= 1
    ) {
      return true
    }

    if (
      actorRole === 'admin' &&
      ['owner', 'admin'].includes(
        member.role,
      )
    ) {
      return true
    }

    return false
  }

  function memberRemovalAllowed(member) {
    if (member.user_id === user?.id) {
      return false
    }

    if (
      member.role === 'owner' &&
      ownerCount <= 1
    ) {
      return false
    }

    if (actorRole === 'owner') {
      return true
    }

    return (
      actorRole === 'admin' &&
      ['member', 'viewer'].includes(
        member.role,
      )
    )
  }

  async function handleInvite(event) {
    event.preventDefault()

    if (
      !organizationId ||
      !inviteEmail.trim() ||
      busyKey
    ) {
      return
    }

    setBusyKey('invite')
    setErrorMessage('')
    setSuccessMessage('')

    try {
      await createOrganizationInvitation({
        organizationId,
        email: inviteEmail,
        role: inviteRole,
      })

      setInviteEmail('')
      setInviteRole('member')

      setSuccessMessage(
        'Invitation created successfully.',
      )

      await load()
    } catch (error) {
      setErrorMessage(
        error?.message ||
          'Invitation could not be created.',
      )
    } finally {
      setBusyKey('')
    }
  }

  async function handleCopyInvitationLink(invitation) {
    if (!invitation?.invitation_id) return

    setErrorMessage('')
    setSuccessMessage('')

    const inviteUrl =
      `${window.location.origin}/login?invite=1`

    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(inviteUrl)
      } else {
        const textarea = document.createElement('textarea')

        textarea.value = inviteUrl
        textarea.setAttribute('readonly', '')
        textarea.style.position = 'fixed'
        textarea.style.opacity = '0'

        document.body.appendChild(textarea)
        textarea.select()

        const copied = document.execCommand('copy')

        document.body.removeChild(textarea)

        if (!copied) {
          throw new Error('Clipboard copy was not available.')
        }
      }

      setSuccessMessage(
        `Invite link copied for ${invitation.invitee_email}.`,
      )
    } catch (error) {
      setErrorMessage(
        error?.message ||
          'Invitation link could not be copied.',
      )
    }
  }

  async function handleRevoke(invitation) {
    if (!invitation?.invitation_id || busyKey) {
      return
    }

    setBusyKey(
      `invite:${invitation.invitation_id}`,
    )
    setErrorMessage('')
    setSuccessMessage('')

    try {
      await revokeOrganizationInvitation(
        invitation.invitation_id,
      )

      setSuccessMessage(
        'Invitation revoked.',
      )

      await load()
    } catch (error) {
      setErrorMessage(
        error?.message ||
          'Invitation could not be revoked.',
      )
    } finally {
      setBusyKey('')
    }
  }

  async function handleRoleChange(
    member,
    nextRole,
  ) {
    if (
      !organizationId ||
      !member?.user_id ||
      busyKey ||
      nextRole === member.role
    ) {
      return
    }

    setBusyKey(
      `role:${member.user_id}`,
    )
    setErrorMessage('')
    setSuccessMessage('')

    try {
      await updateOrganizationMemberRole({
        organizationId,
        userId: member.user_id,
        role: nextRole,
      })

      setSuccessMessage(
        'Member role updated.',
      )

      await load()
    } catch (error) {
      setErrorMessage(
        error?.message ||
          'Member role could not be updated.',
      )
    } finally {
      setBusyKey('')
    }
  }

  async function handleRemove(member) {
    if (
      !organizationId ||
      !member?.user_id ||
      busyKey ||
      !memberRemovalAllowed(member)
    ) {
      return
    }

    const confirmed = window.confirm(
      `Remove ${member.display_name || member.email} from this organization?`,
    )

    if (!confirmed) return

    setBusyKey(
      `remove:${member.user_id}`,
    )
    setErrorMessage('')
    setSuccessMessage('')

    try {
      await removeOrganizationMember({
        organizationId,
        userId: member.user_id,
      })

      setSuccessMessage(
        'Member removed from organization.',
      )

      await load()
    } catch (error) {
      setErrorMessage(
        error?.message ||
          'Member could not be removed.',
      )
    } finally {
      setBusyKey('')
    }
  }

  if (!canManage) {
    return null
  }

  return (
    <section className="settings-panel team-access-panel">
      <div className="handover-section-heading">
        <div>
          <p className="eyebrow">
            TEAM & ACCESS
          </p>
          <h2>Organization Access</h2>
        </div>

        <span>
          {team.length} member
          {team.length === 1 ? '' : 's'}
        </span>
      </div>

      <div className="team-access-summary">
        <article>
          <span>Members</span>
          <strong>{team.length}</strong>
        </article>

        <article>
          <span>Pending invitations</span>
          <strong>
            {pendingInvitations.length}
          </strong>
        </article>

        <article>
          <span>Your authority</span>
          <strong>
            {roleLabel(actorRole)}
          </strong>
        </article>
      </div>

      <section className="team-section">
        <div className="team-section-copy">
          <p className="eyebrow">
            INVITE
          </p>
          <h3>Invite team member</h3>
          <p>
            Invitations are bound to the recipient
            email and expire after 14 days.
          </p>
        </div>

        <form
          className="team-invite-form"
          onSubmit={handleInvite}
        >
          <label>
            <span>Email</span>
            <input
              type="email"
              value={inviteEmail}
              onChange={(event) =>
                setInviteEmail(
                  event.target.value,
                )
              }
              placeholder="name@company.com"
              disabled={Boolean(busyKey)}
              required
            />
          </label>

          <label>
            <span>Role</span>
            <select
              value={inviteRole}
              onChange={(event) =>
                setInviteRole(
                  event.target.value,
                )
              }
              disabled={Boolean(busyKey)}
            >
              {invitationRoles.map((role) => (
                <option
                  key={role}
                  value={role}
                >
                  {roleLabel(role)}
                </option>
              ))}
            </select>
          </label>

          <button
            className="primary-button"
            type="submit"
            disabled={
              Boolean(busyKey) ||
              !inviteEmail.trim()
            }
          >
            {busyKey === 'invite'
              ? 'Creating invitation...'
              : 'Create invitation'}
          </button>
        </form>

        <div className="team-delivery-note">
          <strong>
            Secure invitation record
          </strong>
          <span>
            Copy the secure invitation link from Pending
            Invitations and send it through your preferred
            channel. The recipient must sign in or create an
            account using the exact invited email address.
          </span>
        </div>
      </section>

      <section className="team-section">
        <div className="team-section-copy">
          <p className="eyebrow">
            MEMBERS
          </p>
          <h3>Organization members</h3>
          <p>
            Role changes and removals are enforced
            again by database RPC rules.
          </p>
        </div>

        {loading ? (
          <div className="settings-loading">
            <span
              className="spinner"
              aria-hidden="true"
            />
            <span>Loading team access...</span>
          </div>
        ) : (
          <div className="team-list">
            {team.map((member) => {
              const locked =
                memberRoleLocked(member)

              const removable =
                memberRemovalAllowed(member)

              return (
                <article
                  className="team-member-row"
                  key={member.user_id}
                >
                  <div className="team-member-identity">
                    <strong>
                      {member.display_name ||
                        member.email}
                    </strong>
                    <span>{member.email}</span>
                    <small>
                      Joined {formatDate(member.joined_at)}
                    </small>
                  </div>

                  <div className="team-member-controls">
                    <select
                      aria-label={
                        `Role for ${member.display_name || member.email}`
                      }
                      value={member.role}
                      onChange={(event) =>
                        handleRoleChange(
                          member,
                          event.target.value,
                        )
                      }
                      disabled={
                        locked ||
                        Boolean(busyKey)
                      }
                    >
                      {memberRoleOptions(
                        member,
                      ).map((role) => (
                        <option
                          key={role}
                          value={role}
                        >
                          {roleLabel(role)}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      className="danger-ghost-button"
                      onClick={() =>
                        handleRemove(member)
                      }
                      disabled={
                        !removable ||
                        Boolean(busyKey)
                      }
                    >
                      Remove
                    </button>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </section>

      <section className="team-section">
        <div className="team-section-copy">
          <p className="eyebrow">
            PENDING ACCESS
          </p>
          <h3>Pending invitations</h3>
          <p>
            Revoke invitations that should no longer
            grant organization access.
          </p>
        </div>

        {pendingInvitations.length === 0 ? (
          <div className="team-empty-state">
            No pending invitations.
          </div>
        ) : (
          <div className="team-list">
            {pendingInvitations.map(
              (invitation) => {
                const adminProtected =
                  actorRole === 'admin' &&
                  invitation.invited_role ===
                    'admin'

                return (
                  <article
                    className="team-invitation-row"
                    key={
                      invitation.invitation_id
                    }
                  >
                    <div>
                      <strong>
                        {invitation.invitee_email}
                      </strong>

                      <span>
                        {roleLabel(
                          invitation.invited_role,
                        )}
                        {' | '}
                        expires{' '}
                        {formatDate(
                          invitation.expires_at,
                        )}
                      </span>

                      {invitation.expired && (
                        <small>
                          Invitation expired
                        </small>
                      )}
                    </div>

                    <div className="team-invitation-actions">
                      <button
                        type="button"
                        className="secondary-button"
                        onClick={() =>
                          handleCopyInvitationLink(
                            invitation,
                          )
                        }
                        disabled={Boolean(busyKey)}
                      >
                        Copy invite link
                      </button>

                      <button
                        type="button"
                        className="danger-ghost-button"
                        onClick={() =>
                          handleRevoke(invitation)
                        }
                        disabled={
                          adminProtected ||
                          Boolean(busyKey)
                        }
                      >
                        Revoke
                      </button>
                    </div>
                  </article>
                )
              },
            )}
          </div>
        )}
      </section>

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

      <div className="team-access-footer">
        <strong>
          Direct membership mutation remains blocked.
        </strong>
        <span>
          Team access changes use controlled
          SECURITY DEFINER RPCs with Owner/Admin
          boundaries and final-Owner protection.
        </span>
      </div>
    </section>
  )
}
