import {
  useCallback,
  useEffect,
  useState,
} from 'react'
import { useAuth } from '../auth/AuthContext'
import OnboardingForm from '../tenancy/OnboardingForm'
import {
  acceptOrganizationInvitation,
  listMyPendingInvitations,
} from './teamService'

function roleLabel(role) {
  if (!role) return 'Member'

  return role.charAt(0).toUpperCase() + role.slice(1)
}

function formatDate(value) {
  if (!value) return '-'

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
  }).format(new Date(value))
}

export default function MembershipEntryGate({
  onComplete,
}) {
  const { signOut, user } = useAuth()

  const invitationEntry =
    window.sessionStorage.getItem(
      'shiftbridge.invitationEntry',
    ) === '1'

  const [invitations, setInvitations] = useState([])
  const [loading, setLoading] = useState(true)
  const [acceptingId, setAcceptingId] = useState('')
  const [errorMessage, setErrorMessage] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setErrorMessage('')

    try {
      const next =
        await listMyPendingInvitations()

      setInvitations(next)
    } catch (error) {
      setErrorMessage(
        error?.message ||
          'Pending invitations could not be checked.',
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function handleAccept(invitation) {
    if (
      !invitation?.invitation_id ||
      acceptingId
    ) {
      return
    }

    setAcceptingId(
      invitation.invitation_id,
    )
    setErrorMessage('')

    try {
      await acceptOrganizationInvitation(
        invitation.invitation_id,
      )

      window.sessionStorage.removeItem(
        'shiftbridge.invitationEntry',
      )

      onComplete()
    } catch (error) {
      setErrorMessage(
        error?.message ||
          'Invitation could not be accepted.',
      )

      setAcceptingId('')
    }
  }

  if (loading) {
    return (
      <section className="shell-state-card">
        <span
          className="spinner"
          aria-hidden="true"
        />

        <div>
          <strong>
            Checking organization invitations
          </strong>

          <p>
            Matching active invitations to{' '}
            {user?.email || 'your authenticated account'}.
          </p>
        </div>
      </section>
    )
  }

  if (errorMessage) {
    return (
      <section className="shell-state-card shell-state-error">
        <div>
          <strong>
            Invitation check could not be completed.
          </strong>

          <p>{errorMessage}</p>
        </div>

        <button
          type="button"
          className="secondary-button"
          onClick={load}
        >
          Retry invitation check
        </button>
      </section>
    )
  }

  if (
    invitations.length === 0 &&
    invitationEntry
  ) {
    return (
      <section className="invitation-entry-card">
        <p className="eyebrow">
          INVITATION ACCOUNT CHECK
        </p>

        <h2>No invitation matches this account</h2>

        <p className="muted">
          You opened ShiftBridge through an invitation link,
          but there is no active invitation for the currently
          authenticated email.
        </p>

        <div className="invitation-entry-account">
          <span>Signed in as</span>
          <strong>
            {user?.email || 'Authenticated account'}
          </strong>
        </div>

        <div className="settings-message error">
          Sign out and use the exact email address that received
          the invitation. Expired or revoked invitations also
          cannot be accepted.
        </div>

        <button
          type="button"
          className="primary-button"
          onClick={async () => {
            await signOut()
            window.location.assign('/login?invite=1')
          }}
        >
          Sign out and use invited email
        </button>
      </section>
    )
  }

  if (invitations.length === 0) {
    return (
      <OnboardingForm
        onComplete={onComplete}
      />
    )
  }

  return (
    <section className="invitation-entry-card">
      <p className="eyebrow">
        ORGANIZATION INVITATION
      </p>

      <h2>
        Join your invited organization
      </h2>

      <p className="muted">
        Your authenticated email matches an active
        ShiftBridge organization invitation. Accept
        the invitation before creating a separate
        organization.
      </p>

      <div className="invitation-entry-account">
        <span>Signed in as</span>
        <strong>
          {user?.email || 'Authenticated account'}
        </strong>
      </div>

      <div className="invitation-entry-list">
        {invitations.map((invitation) => (
          <article
            key={invitation.invitation_id}
          >
            <div>
              <span>Organization</span>
              <strong>
                {invitation.organization_name}
              </strong>
            </div>

            <div>
              <span>Assigned role</span>
              <strong>
                {roleLabel(
                  invitation.invited_role,
                )}
              </strong>
            </div>

            <div>
              <span>Expires</span>
              <strong>
                {formatDate(
                  invitation.expires_at,
                )}
              </strong>
            </div>

            <button
              type="button"
              className="primary-button"
              onClick={() =>
                handleAccept(invitation)
              }
              disabled={Boolean(acceptingId)}
            >
              {acceptingId ===
              invitation.invitation_id
                ? 'Joining organization...'
                : 'Accept invitation'}
            </button>
          </article>
        ))}
      </div>

      <div className="security-note dark-note">
        <strong>
          Email-bound invitation
        </strong>

        <span>
          Acceptance succeeds only when the
          authenticated account email matches the
          invited email. Membership is created inside
          the secured database RPC.
        </span>
      </div>
    </section>
  )
}
