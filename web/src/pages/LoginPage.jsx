import { useEffect, useState } from 'react'
import {
  Navigate,
  useSearchParams,
} from 'react-router-dom'
import { useAuth } from '../features/auth/AuthContext'

export default function LoginPage() {
  const { isSupabaseConfigured, loading, signIn, signUp, user } = useAuth()
  const [searchParams] = useSearchParams()

  const inviteFromUrl =
    searchParams.get('invite') === '1'

  const invitationEntry =
    inviteFromUrl ||
    window.sessionStorage.getItem(
      'shiftbridge.invitationEntry',
    ) === '1'

  const [mode, setMode] = useState('signin')
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [message, setMessage] = useState('')
  const [errorMessage, setErrorMessage] = useState('')

  useEffect(() => {
    if (!inviteFromUrl) return

    window.sessionStorage.setItem(
      'shiftbridge.invitationEntry',
      '1',
    )
  }, [inviteFromUrl])

  if (!loading && user) {
    return <Navigate to="/app" replace />
  }

  const isSignup = mode === 'signup'

  const handleSubmit = async (event) => {
    event.preventDefault()
    setSubmitting(true)
    setMessage('')
    setErrorMessage('')

    try {
      if (!isSupabaseConfigured) {
        throw new Error('Supabase environment is not configured.')
      }

      if (isSignup) {
        const { data, error } = await signUp({ email, password, displayName })

        if (error) throw error

        if (!data.session) {
          setMessage(
            'Account created. Check your email if confirmation is enabled, then sign in.',
          )
        } else {
          setMessage('Account created and signed in.')
        }
      } else {
        const { error } = await signIn({ email, password })
        if (error) throw error
      }
    } catch (error) {
      setErrorMessage(error?.message || 'Authentication failed.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="auth-shell">
      <section className="brand-panel">
        <div>
          <p className="eyebrow">OPSCARRY</p>
          <h1>Digital shift handover, built for controlled operations.</h1>
          <p className="brand-copy">
            Secure authentication provides controlled access before any organization or
            operational workspace can be entered.
          </p>
        </div>

        <div className="security-note">
          <strong>Security baseline</strong>
          <span>Tenant data remains protected by PostgreSQL RLS.</span>
        </div>
      </section>

      <section className="auth-panel">
        <div className="auth-card">
          <p className="eyebrow">
            {invitationEntry
              ? 'ORGANIZATION INVITATION'
              : isSignup
                ? 'CREATE ACCOUNT'
                : 'WELCOME BACK'}
          </p>

          <h2>
            {invitationEntry
              ? isSignup
                ? 'Create your invited account'
                : 'Sign in to your invitation'
              : isSignup
                ? 'Create your OpsCarry account'
                : 'Sign in'}
          </h2>

          {invitationEntry && (
            <div className="invite-login-notice">
              <strong>You have been invited to OpsCarry.</strong>
              <span>
                Use the exact email address that received the
                invitation. After authentication, ShiftBridge will
                securely match your pending organization access.
              </span>
            </div>
          )}

          <p className="muted">
            {isSignup
              ? invitationEntry
                ? 'Create the account with the invited email address. Organization access is granted only after invitation acceptance.'
                : 'This creates an authenticated user only. Organization onboarding remains controlled.'
              : invitationEntry
                ? 'Sign in with the invited email address to continue.'
                : 'Use your authenticated OpsCarry account to continue.'}
          </p>

          <form onSubmit={handleSubmit} className="auth-form">
            {isSignup && (
              <label>
                Display name
                <input
                  type="text"
                  value={displayName}
                  onChange={(event) => setDisplayName(event.target.value)}
                  minLength={1}
                  maxLength={120}
                  autoComplete="name"
                  required
                />
              </label>
            )}

            <label>
              Email
              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="email"
                required
              />
            </label>

            <label>
              Password
              <input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete={isSignup ? 'new-password' : 'current-password'}
                minLength={8}
                required
              />
            </label>

            {errorMessage && <div className="alert error">{errorMessage}</div>}
            {message && <div className="alert success">{message}</div>}

            <button type="submit" className="primary-button" disabled={submitting}>
              {submitting
                ? 'Working...'
                : isSignup
                  ? 'Create account'
                  : 'Sign in'}
            </button>
          </form>

          <button
            type="button"
            className="text-button"
            onClick={() => {
              setMode(isSignup ? 'signin' : 'signup')
              setMessage('')
              setErrorMessage('')
            }}
          >
            {isSignup
              ? 'Already have an account? Sign in'
              : 'Need an account? Create one'}
          </button>
        </div>
      </section>
    </main>
  )
}
