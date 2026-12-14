import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import TeamAccessPanel from '../team/TeamAccessPanel'
import WorkspaceManagementPanel from '../tenancy/WorkspaceManagementPanel'
import { useTenant } from '../tenancy/useTenant'
import {
  loadWorkspaceSettings,
  updateWorkspaceSettings,
} from './settingsService'

function normalizeTime(value, fallback) {
  const text = String(value || '').trim()

  if (!text) return fallback

  return text.slice(0, 5)
}

function createDraft(settings) {
  return {
    timezone: settings?.timezone || 'UTC',
    dayShiftLabel: settings?.day_shift_label || 'Day Shift',
    dayShiftStart: normalizeTime(
      settings?.day_shift_start,
      '06:00',
    ),
    nightShiftLabel:
      settings?.night_shift_label || 'Night Shift',
    nightShiftStart: normalizeTime(
      settings?.night_shift_start,
      '18:00',
    ),
    reportDefaultPeriodDays: String(
      settings?.report_default_period_days ?? 7,
    ),
  }
}

function roleLabel(role) {
  if (!role) return 'Unknown'

  return role.charAt(0).toUpperCase() + role.slice(1)
}

const PRIORITY_TIMEZONES = [
  'UTC',
  'Asia/Jakarta',
  'Asia/Makassar',
  'Asia/Jayapura',
  'Asia/Singapore',
  'Asia/Kuala_Lumpur',
]

function getTimezoneOptions() {
  let supported = []

  try {
    if (
      typeof Intl.supportedValuesOf === 'function'
    ) {
      supported =
        Intl.supportedValuesOf('timeZone')
    }
  } catch {
    supported = []
  }

  const fallback = [
    'Asia/Bangkok',
    'Asia/Manila',
    'Asia/Tokyo',
    'Asia/Seoul',
    'Asia/Hong_Kong',
    'Asia/Dubai',
    'Europe/London',
    'Europe/Paris',
    'America/New_York',
    'America/Chicago',
    'America/Denver',
    'America/Los_Angeles',
    'Australia/Perth',
    'Australia/Sydney',
    'Pacific/Auckland',
  ]

  return [
    ...new Set([
      ...PRIORITY_TIMEZONES,
      ...(supported.length
        ? supported
        : fallback),
    ]),
  ]
}

const TIMEZONE_OPTIONS =
  getTimezoneOptions()

export default function SettingsPage() {
  const tenant = useTenant()
  const workspaceId = tenant.activeWorkspace?.id
  const role = tenant.membership?.role || ''

  const canManage =
    role === 'owner' || role === 'admin'

  const [settings, setSettings] = useState(null)
  const [draft, setDraft] = useState(() =>
    createDraft(null),
  )
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [successMessage, setSuccessMessage] = useState('')

  const loadSettings = useCallback(async () => {
    if (!workspaceId) {
      setSettings(null)
      setDraft(createDraft(null))
      setLoading(false)
      return
    }

    setLoading(true)
    setErrorMessage('')
    setSuccessMessage('')

    try {
      const nextSettings =
        await loadWorkspaceSettings(workspaceId)

      setSettings(nextSettings)
      setDraft(createDraft(nextSettings))
    } catch (error) {
      setErrorMessage(
        error?.message ||
          'Workspace settings could not be loaded.',
      )
    } finally {
      setLoading(false)
    }
  }, [workspaceId])

  useEffect(() => {
    loadSettings()
  }, [loadSettings])

  const persistedDraft = useMemo(
    () => createDraft(settings),
    [settings],
  )

  const dirty =
    JSON.stringify(draft) !==
    JSON.stringify(persistedDraft)

  function updateDraft(field, value) {
    setDraft((current) => ({
      ...current,
      [field]: value,
    }))

    setSuccessMessage('')
  }

  function resetDraft() {
    setDraft(persistedDraft)
    setErrorMessage('')
    setSuccessMessage('')
  }

  function validate() {
    const timezone = draft.timezone.trim()
    const dayLabel = draft.dayShiftLabel.trim()
    const nightLabel = draft.nightShiftLabel.trim()
    const reportDays =
      Number(draft.reportDefaultPeriodDays)

    if (!timezone) {
      return 'Operational timezone is required.'
    }

    if (!dayLabel || !nightLabel) {
      return 'Both shift labels are required.'
    }

    if (
      dayLabel.toLowerCase() ===
      nightLabel.toLowerCase()
    ) {
      return 'Day Shift and Night Shift labels must be different.'
    }

    if (
      !draft.dayShiftStart ||
      !draft.nightShiftStart
    ) {
      return 'Both shift start times are required.'
    }

    if (
      draft.dayShiftStart ===
      draft.nightShiftStart
    ) {
      return 'Shift start times must be different.'
    }

    if (
      !Number.isInteger(reportDays) ||
      reportDays < 1 ||
      reportDays > 365
    ) {
      return 'Default reporting period must be between 1 and 365 days.'
    }

    return ''
  }

  async function handleSave(event) {
    event.preventDefault()

    if (!workspaceId || !canManage || saving) return

    const validationError = validate()

    if (validationError) {
      setErrorMessage(validationError)
      setSuccessMessage('')
      return
    }

    setSaving(true)
    setErrorMessage('')
    setSuccessMessage('')

    try {
      const updated =
        await updateWorkspaceSettings({
          workspaceId,
          ...draft,
        })

      setSettings(updated)
      setDraft(createDraft(updated))
      setSuccessMessage(
        'Workspace settings saved successfully.',
      )
    } catch (error) {
      setErrorMessage(
        error?.message ||
          'Workspace settings could not be saved.',
      )
    } finally {
      setSaving(false)
    }
  }

  if (!tenant.activeWorkspace) {
    return null
  }

  return (
    <section className="module-page settings-page">
      <header className="module-heading">
        <div>
          <p className="eyebrow">ADMINISTRATION</p>
          <h1>Workspace Settings</h1>
          <p className="intro">
            Manage operational defaults for the active
            workspace. Settings remain isolated by workspace
            and protected by authenticated Supabase RLS.
          </p>
        </div>

        <Link
          className="module-back-link"
          to="/app/overview"
        >
          Back to Overview
        </Link>
      </header>

      <section
        className="settings-context-grid"
        aria-label="Settings context"
      >
        <article>
          <span>Organization</span>
          <strong>
            {tenant.organization?.name || 'Organization'}
          </strong>
        </article>

        <article>
          <span>Active workspace</span>
          <strong>
            {tenant.activeWorkspace.name}
          </strong>
        </article>

        <article>
          <span>Access role</span>
          <strong>{roleLabel(role)}</strong>
        </article>

        <article>
          <span>Settings access</span>
          <strong>
            {canManage ? 'Manage' : 'Read only'}
          </strong>
        </article>
      </section>

      <section className="settings-panel">
        <div className="handover-section-heading">
          <div>
            <p className="eyebrow">
              OPERATIONAL CONFIGURATION
            </p>
            <h2>Workspace Defaults</h2>
          </div>

          <span>
            {tenant.activeWorkspace.name}
          </span>
        </div>

        {!canManage && (
          <div className="security-note">
            <strong>Read-only settings access</strong>
            <span>
              Only Owner and Admin roles can change
              workspace configuration.
            </span>
          </div>
        )}

        {loading && (
          <div
            className="settings-loading"
            aria-live="polite"
          >
            <span
              className="spinner"
              aria-hidden="true"
            />
            <span>
              Loading workspace settings through RLS...
            </span>
          </div>
        )}

        {!loading && (
          <form
            className="settings-form"
            onSubmit={handleSave}
          >
            <section className="settings-section">
              <div>
                <p className="eyebrow">
                  TIME & LOCATION
                </p>
                <h3>Operational Timezone</h3>
                <p>
                  Use an IANA timezone such as
                  Asia/Jakarta. Phase 1J-C will consume
                  this configuration in operational
                  modules.
                </p>
              </div>

              <div className="settings-form-grid">
                <label>
                  <span>Timezone</span>
                  <select
                    value={draft.timezone}
                    onChange={(event) =>
                      updateDraft(
                        'timezone',
                        event.target.value,
                      )
                    }
                    disabled={!canManage || saving}
                    required
                  >
                    {TIMEZONE_OPTIONS.map(
                      (timeZone) => (
                        <option
                          key={timeZone}
                          value={timeZone}
                        >
                          {timeZone}
                        </option>
                      ),
                    )}
                  </select>
                </label>
              </div>
            </section>

            <section className="settings-section">
              <div>
                <p className="eyebrow">
                  SHIFT STRUCTURE
                </p>
                <h3>Operational Shifts</h3>
                <p>
                  Define the two primary shift names and
                  their local start times.
                </p>
              </div>

              <div className="settings-form-grid two">
                <label>
                  <span>Day Shift label</span>
                  <input
                    type="text"
                    value={draft.dayShiftLabel}
                    onChange={(event) =>
                      updateDraft(
                        'dayShiftLabel',
                        event.target.value,
                      )
                    }
                    maxLength={80}
                    disabled={!canManage || saving}
                    required
                  />
                </label>

                <label>
                  <span>Day Shift start</span>
                  <input
                    type="time"
                    value={draft.dayShiftStart}
                    onChange={(event) =>
                      updateDraft(
                        'dayShiftStart',
                        event.target.value,
                      )
                    }
                    disabled={!canManage || saving}
                    required
                  />
                </label>

                <label>
                  <span>Night Shift label</span>
                  <input
                    type="text"
                    value={draft.nightShiftLabel}
                    onChange={(event) =>
                      updateDraft(
                        'nightShiftLabel',
                        event.target.value,
                      )
                    }
                    maxLength={80}
                    disabled={!canManage || saving}
                    required
                  />
                </label>

                <label>
                  <span>Night Shift start</span>
                  <input
                    type="time"
                    value={draft.nightShiftStart}
                    onChange={(event) =>
                      updateDraft(
                        'nightShiftStart',
                        event.target.value,
                      )
                    }
                    disabled={!canManage || saving}
                    required
                  />
                </label>
              </div>
            </section>

            <section className="settings-section">
              <div>
                <p className="eyebrow">
                  REPORTING DEFAULTS
                </p>
                <h3>Default Reporting Window</h3>
                <p>
                  Sets the preferred reporting period for
                  the active workspace.
                </p>
              </div>

              <div className="settings-form-grid">
                <label>
                  <span>Default period (days)</span>
                  <input
                    type="number"
                    min="1"
                    max="365"
                    step="1"
                    value={
                      draft.reportDefaultPeriodDays
                    }
                    onChange={(event) =>
                      updateDraft(
                        'reportDefaultPeriodDays',
                        event.target.value,
                      )
                    }
                    disabled={!canManage || saving}
                    required
                  />
                </label>
              </div>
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

            <div className="settings-actions">
              <button
                className="secondary-button"
                type="button"
                onClick={resetDraft}
                disabled={
                  !canManage ||
                  saving ||
                  !dirty
                }
              >
                Reset changes
              </button>

              <button
                className="primary-button"
                type="submit"
                disabled={
                  !canManage ||
                  saving ||
                  !dirty
                }
              >
                {saving
                  ? 'Saving...'
                  : 'Save workspace settings'}
              </button>
            </div>
          </form>
        )}
      </section>

      <WorkspaceManagementPanel />

      <TeamAccessPanel />

      <section className="settings-integrity-note">
        <strong>
          Configuration is workspace-bound.
        </strong>
        <span>
          Members and Viewers may read configuration.
          Only Owner and Admin roles can update it.
          Browser INSERT and hard DELETE remain blocked.
        </span>
      </section>
    </section>
  )
}
