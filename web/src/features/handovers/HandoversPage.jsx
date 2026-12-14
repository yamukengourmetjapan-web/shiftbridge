import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { loadWorkspaceSettings } from '../settings/settingsService'
import { useTenant } from '../tenancy/useTenant'
import {
  archiveHandover,
  createHandover,
  listHandovers,
  setHandoverStatus,
  updateHandoverDetails,
} from './handoverService'

function getLocalDate(timeZone) {
  const now = new Date()

  try {
    const options = {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }

    if (timeZone) {
      options.timeZone = timeZone
    }

    const parts = new Intl.DateTimeFormat(
      'en-US',
      options,
    ).formatToParts(now)

    const values = Object.fromEntries(
      parts
        .filter((part) => part.type !== 'literal')
        .map((part) => [part.type, part.value]),
    )

    return `${values.year}-${values.month}-${values.day}`
  } catch {
    const offset =
      now.getTimezoneOffset() * 60_000

    return new Date(
      now.getTime() - offset,
    )
      .toISOString()
      .slice(0, 10)
  }
}

function getCurrentMinutes(timeZone) {
  const now = new Date()

  try {
    const options = {
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }

    if (timeZone) {
      options.timeZone = timeZone
    }

    const parts = new Intl.DateTimeFormat(
      'en-US',
      options,
    ).formatToParts(now)

    const values = Object.fromEntries(
      parts
        .filter((part) => part.type !== 'literal')
        .map((part) => [part.type, part.value]),
    )

    const hour = Number(values.hour)
    const minute = Number(values.minute)

    return (
      (hour === 24 ? 0 : hour) * 60 +
      minute
    )
  } catch {
    return (
      now.getHours() * 60 +
      now.getMinutes()
    )
  }
}

function parseClockMinutes(value, fallback) {
  const source = String(value || fallback)
    .slice(0, 5)

  const [hourText, minuteText] =
    source.split(':')

  const hour = Number(hourText)
  const minute = Number(minuteText)

  if (
    !Number.isInteger(hour) ||
    !Number.isInteger(minute) ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59
  ) {
    return parseClockMinutes(fallback, '00:00')
  }

  return hour * 60 + minute
}

function resolveDefaultShift(settings) {
  const dayLabel =
    settings?.day_shift_label || 'Day Shift'

  const nightLabel =
    settings?.night_shift_label || 'Night Shift'

  const dayStart = parseClockMinutes(
    settings?.day_shift_start,
    '06:00',
  )

  const nightStart = parseClockMinutes(
    settings?.night_shift_start,
    '18:00',
  )

  if (dayStart === nightStart) {
    return dayLabel
  }

  const current = getCurrentMinutes(
    settings?.timezone,
  )

  const dayActive =
    dayStart < nightStart
      ? current >= dayStart &&
        current < nightStart
      : current >= dayStart ||
        current < nightStart

  return dayActive
    ? dayLabel
    : nightLabel
}

function formatDate(value) {
  if (!value) return '-'

  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  }).format(new Date(`${value}T00:00:00`))
}

function formatDateTime(value, timeZone) {
  if (!value) return '-'

  const options = {
    dateStyle: 'medium',
    timeStyle: 'short',
  }

  if (timeZone) {
    options.timeZone = timeZone
  }

  try {
    return new Intl.DateTimeFormat(
      undefined,
      options,
    ).format(new Date(value))
  } catch {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(value))
  }
}

function normalize(value) {
  return String(value ?? '').trim().toLowerCase()
}

function conditionLabel(value) {
  const labels = {
    normal: 'Normal',
    attention: 'Needs attention',
    restricted: 'Restricted',
    stopped: 'Stopped',
  }

  return labels[value] ?? value
}

const emptyFilters = {
  search: '',
  status: 'all',
  critical: 'all',
  shift: 'all',
  condition: 'all',
  from: '',
  to: '',
}

export default function HandoversPage() {
  const { user } = useAuth()
  const tenant = useTenant()
  const workspaceId = tenant.activeWorkspace?.id
  const canWrite = tenant.membership?.role !== 'viewer'

  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [actionError, setActionError] = useState('')
  const [saving, setSaving] = useState(false)
  const [workspaceSettings, setWorkspaceSettings] = useState(null)

  const [handoverDate, setHandoverDate] = useState(getLocalDate)
  const [shiftLabel, setShiftLabel] = useState('Day Shift')
  const [title, setTitle] = useState('')
  const [summary, setSummary] = useState('')
  const [operationalArea, setOperationalArea] = useState('')
  const [shiftPic, setShiftPic] = useState('')
  const [operationalCondition, setOperationalCondition] = useState('normal')
  const [nextShiftFocus, setNextShiftFocus] = useState('')
  const [isCritical, setIsCritical] = useState(false)

  const [filters, setFilters] = useState(emptyFilters)
  const [editingId, setEditingId] = useState(null)
  const [editDraft, setEditDraft] = useState(null)
  const [editingSaving, setEditingSaving] = useState(false)

  const load = useCallback(async () => {
    if (!workspaceId) return

    setLoading(true)
    setLoadError('')

    try {
      const nextItems = await listHandovers(workspaceId)
      setItems(nextItems)
    } catch (error) {
      setLoadError(error.message || 'Unable to load handovers.')
    } finally {
      setLoading(false)
    }
  }, [workspaceId])

  const loadConfiguration = useCallback(async () => {
    if (!workspaceId) return

    try {
      const settings =
        await loadWorkspaceSettings(workspaceId)

      setWorkspaceSettings(settings)
    } catch {
      setWorkspaceSettings(null)
    }
  }, [workspaceId])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    loadConfiguration()
  }, [loadConfiguration])

  useEffect(() => {
    if (!workspaceSettings) return

    setHandoverDate(
      getLocalDate(workspaceSettings.timezone),
    )

    setShiftLabel(
      resolveDefaultShift(workspaceSettings),
    )
  }, [workspaceSettings])

  useEffect(() => {
    setEditingId(null)
    setEditDraft(null)
    setFilters(emptyFilters)
    setWorkspaceSettings(null)
  }, [workspaceId])

  const configuredShifts = useMemo(
    () =>
      [
        workspaceSettings?.day_shift_label ||
          'Day Shift',
        workspaceSettings?.night_shift_label ||
          'Night Shift',
      ].filter(
        (value, index, values) =>
          value &&
          values.indexOf(value) === index,
      ),
    [workspaceSettings],
  )

  const shifts = useMemo(
    () =>
      [
        ...new Set([
          ...configuredShifts,
          ...items
            .map((item) => item.shift_label)
            .filter(Boolean),
        ]),
      ].sort((a, b) => a.localeCompare(b)),
    [configuredShifts, items],
  )

  const editShiftOptions = useMemo(() => {
    const values = [...configuredShifts]

    if (
      editDraft?.shiftLabel &&
      !values.includes(editDraft.shiftLabel)
    ) {
      values.push(editDraft.shiftLabel)
    }

    return values
  }, [configuredShifts, editDraft?.shiftLabel])

  const metrics = useMemo(() => {
    const open = items.filter((item) => item.status === 'open').length
    const completed = items.filter((item) => item.status === 'completed').length
    const critical = items.filter(
      (item) => item.is_critical && item.status === 'open',
    ).length
    const restricted = items.filter(
      (item) =>
        item.status === 'open' &&
        ['restricted', 'stopped'].includes(item.operational_condition),
    ).length

    return {
      total: items.length,
      open,
      completed,
      critical,
      restricted,
    }
  }, [items])

  const visibleItems = useMemo(() => {
    const search = normalize(filters.search)

    return items.filter((item) => {
      if (filters.status !== 'all' && item.status !== filters.status) {
        return false
      }

      if (filters.critical === 'critical' && !item.is_critical) {
        return false
      }

      if (filters.critical === 'standard' && item.is_critical) {
        return false
      }

      if (filters.shift !== 'all' && item.shift_label !== filters.shift) {
        return false
      }

      if (
        filters.condition !== 'all' &&
        item.operational_condition !== filters.condition
      ) {
        return false
      }

      if (filters.from && item.handover_date < filters.from) {
        return false
      }

      if (filters.to && item.handover_date > filters.to) {
        return false
      }

      if (search) {
        const haystack = normalize(
          [
            item.title,
            item.summary,
            item.shift_label,
            item.handover_date,
            item.operational_area,
            item.shift_pic,
            item.operational_condition,
            item.next_shift_focus,
          ].join(' '),
        )

        if (!haystack.includes(search)) {
          return false
        }
      }

      return true
    })
  }, [filters, items])

  const hasFilters = useMemo(
    () =>
      Object.entries(filters).some(([key, value]) => {
        if (key === 'search') return Boolean(value.trim())
        if (key === 'from' || key === 'to') return Boolean(value)
        return value !== 'all'
      }),
    [filters],
  )

  const handleCreate = async (event) => {
    event.preventDefault()

    if (!workspaceId || !user?.id || !canWrite) return

    setSaving(true)
    setActionError('')

    try {
      const created = await createHandover({
        workspaceId,
        handoverDate,
        shiftLabel,
        title,
        summary,
        operationalArea,
        shiftPic,
        operationalCondition,
        nextShiftFocus,
        isCritical,
        userId: user.id,
      })

      setItems((current) => [created, ...current])
      setTitle('')
      setSummary('')
      setOperationalArea('')
      setShiftPic('')
      setOperationalCondition('normal')
      setNextShiftFocus('')
      setIsCritical(false)
    } catch (error) {
      setActionError(error.message || 'Unable to create handover.')
    } finally {
      setSaving(false)
    }
  }

  const handleStatus = async (item) => {
    if (!workspaceId || !canWrite) return

    setActionError('')

    const nextStatus = item.status === 'completed' ? 'open' : 'completed'

    try {
      const updated = await setHandoverStatus({
        id: item.id,
        workspaceId,
        status: nextStatus,
      })

      setItems((current) =>
        current.map((candidate) =>
          candidate.id === updated.id ? updated : candidate,
        ),
      )

      if (updated.status === 'completed' && editingId === updated.id) {
        setEditingId(null)
        setEditDraft(null)
      }
    } catch (error) {
      setActionError(error.message || 'Unable to update handover.')
    }
  }

  const startEdit = (item) => {
    if (!canWrite || item.status !== 'open') return

    setActionError('')
    setEditingId(item.id)
    setEditDraft({
      handoverDate: item.handover_date,
      shiftLabel: item.shift_label,
      title: item.title,
      summary: item.summary || '',
      operationalArea: item.operational_area || '',
      shiftPic: item.shift_pic || '',
      operationalCondition: item.operational_condition || 'normal',
      nextShiftFocus: item.next_shift_focus || '',
      isCritical: item.is_critical,
    })
  }

  const cancelEdit = () => {
    setEditingId(null)
    setEditDraft(null)
  }

  const handleEditSave = async (event, item) => {
    event.preventDefault()

    if (!workspaceId || !editDraft || !canWrite) return

    setEditingSaving(true)
    setActionError('')

    try {
      const updated = await updateHandoverDetails({
        id: item.id,
        workspaceId,
        ...editDraft,
      })

      setItems((current) =>
        current.map((candidate) =>
          candidate.id === updated.id ? updated : candidate,
        ),
      )

      setEditingId(null)
      setEditDraft(null)
    } catch (error) {
      setActionError(
        error.message ||
          'Unable to edit handover. Completed records must be reopened first.',
      )
    } finally {
      setEditingSaving(false)
    }
  }

  const handleArchive = async (item) => {
    if (!workspaceId || !canWrite) return

    const confirmed = window.confirm(
      `Remove "${item.title}" from the active handover list? The record remains archived for auditability.`,
    )

    if (!confirmed) return

    setActionError('')

    try {
      await archiveHandover({
        id: item.id,
        workspaceId,
      })

      setItems((current) =>
        current.filter((candidate) => candidate.id !== item.id),
      )

      if (editingId === item.id) {
        setEditingId(null)
        setEditDraft(null)
      }
    } catch (error) {
      setActionError(error.message || 'Unable to remove handover.')
    }
  }

  const updateFilter = (name, value) => {
    setFilters((current) => ({
      ...current,
      [name]: value,
    }))
  }

  return (
    <section className="module-page handovers-page">
      <div className="module-heading">
        <div>
          <p className="eyebrow">SHIFT OPERATIONS</p>
          <h1>Handovers</h1>
          <p className="intro">
            Rich operational context, controlled workflow integrity, and
            source-linked outstanding actions for the active workspace.
          </p>
        </div>

        <Link
          className="module-back-link"
          to="/app/overview"
        >
          &larr; Back to Overview
        </Link>
      </div>

      <div className="handover-metrics">
        <article>
          <span>Total active</span>
          <strong>{metrics.total}</strong>
        </article>
        <article>
          <span>Open</span>
          <strong>{metrics.open}</strong>
        </article>
        <article>
          <span>Completed</span>
          <strong>{metrics.completed}</strong>
        </article>
        <article>
          <span>Critical open</span>
          <strong>{metrics.critical}</strong>
        </article>
        <article>
          <span>Restricted / stopped</span>
          <strong>{metrics.restricted}</strong>
        </article>
      </div>

      <section className="handover-create-panel">
        <div className="handover-section-heading">
          <div>
            <p className="eyebrow">NEW HANDOVER</p>
            <h2>Create shift record</h2>
          </div>

          <span>
            {tenant.activeWorkspace.name}
            {tenant.activeWorkspace.code
              ? ` (${tenant.activeWorkspace.code})`
              : ''}
          </span>
        </div>

        {!canWrite && (
          <div className="security-note">
            <strong>Read-only membership</strong>
            <span>Viewer role cannot create or modify handovers.</span>
          </div>
        )}

        {canWrite && (
          <form className="handover-form" onSubmit={handleCreate}>
            <div className="handover-form-row two">
              <label>
                <span>Date</span>
                <input
                  type="date"
                  value={handoverDate}
                  onChange={(event) => setHandoverDate(event.target.value)}
                  required
                />
              </label>

              <label>
                <span>Shift</span>
                <select
                  value={shiftLabel}
                  onChange={(event) => setShiftLabel(event.target.value)}
                  required
                >
                  {configuredShifts.map((shift) => (
                    <option
                      key={shift}
                      value={shift}
                    >
                      {shift}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label>
              <span>Handover title</span>
              <input
                type="text"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                minLength={2}
                maxLength={160}
                placeholder="Example: Crusher feed restriction at ROM 2"
                required
              />
            </label>

            <div className="handover-form-row two">
              <label>
                <span>Operational area / location</span>
                <input
                  type="text"
                  value={operationalArea}
                  onChange={(event) => setOperationalArea(event.target.value)}
                  maxLength={160}
                  placeholder="Example: ROM 2 / Crusher Area"
                />
              </label>

              <label>
                <span>Shift PIC</span>
                <input
                  type="text"
                  value={shiftPic}
                  onChange={(event) => setShiftPic(event.target.value)}
                  maxLength={160}
                  placeholder="Person responsible for this shift"
                />
              </label>
            </div>

            <label>
              <span>Operational condition</span>
              <select
                value={operationalCondition}
                onChange={(event) =>
                  setOperationalCondition(event.target.value)
                }
              >
                <option value="normal">Normal</option>
                <option value="attention">Needs attention</option>
                <option value="restricted">Restricted</option>
                <option value="stopped">Stopped</option>
              </select>
            </label>

            <label>
              <span>Summary / notes</span>
              <textarea
                value={summary}
                onChange={(event) => setSummary(event.target.value)}
                maxLength={8000}
                rows={4}
                placeholder="Key status, risks, pending work, or instructions for the next shift."
              />
            </label>

            <label>
              <span>Next shift focus</span>
              <textarea
                value={nextShiftFocus}
                onChange={(event) => setNextShiftFocus(event.target.value)}
                maxLength={4000}
                rows={3}
                placeholder="What must the incoming shift monitor, continue, or verify?"
              />
            </label>

            <label className="handover-critical-toggle">
              <input
                type="checkbox"
                checked={isCritical}
                onChange={(event) => setIsCritical(event.target.checked)}
              />
              <span>
                <strong>Critical handover</strong>
                <small>Flag this item for higher operational visibility.</small>
              </span>
            </label>

            {actionError && <div className="alert error">{actionError}</div>}

            <button
              type="submit"
              className="primary-button"
              disabled={saving || !title.trim() || !shiftLabel.trim()}
            >
              {saving ? 'Creating handover...' : 'Create handover'}
            </button>
          </form>
        )}
      </section>

      <section className="handover-filter-panel">
        <div className="handover-section-heading">
          <div>
            <p className="eyebrow">FILTERS</p>
            <h2>Find operational records</h2>
          </div>

          <div className="handover-filter-summary">
            <strong>
              {visibleItems.length} of {items.length}
            </strong>
            <span>active record(s)</span>
          </div>
        </div>

        <div className="handover-filter-grid">
          <label className="wide">
            <span>Search</span>
            <input
              type="search"
              value={filters.search}
              onChange={(event) => updateFilter('search', event.target.value)}
              placeholder="Title, area, PIC, notes, shift, or next focus"
            />
          </label>

          <label>
            <span>Status</span>
            <select
              value={filters.status}
              onChange={(event) => updateFilter('status', event.target.value)}
            >
              <option value="all">All statuses</option>
              <option value="open">Open</option>
              <option value="completed">Completed</option>
            </select>
          </label>

          <label>
            <span>Critical</span>
            <select
              value={filters.critical}
              onChange={(event) => updateFilter('critical', event.target.value)}
            >
              <option value="all">All visibility</option>
              <option value="critical">Critical only</option>
              <option value="standard">Non-critical only</option>
            </select>
          </label>

          <label>
            <span>Shift</span>
            <select
              value={filters.shift}
              onChange={(event) => updateFilter('shift', event.target.value)}
            >
              <option value="all">All shifts</option>
              {shifts.map((shift) => (
                <option value={shift} key={shift}>
                  {shift}
                </option>
              ))}
            </select>
          </label>

          <label>
            <span>Condition</span>
            <select
              value={filters.condition}
              onChange={(event) => updateFilter('condition', event.target.value)}
            >
              <option value="all">All conditions</option>
              <option value="normal">Normal</option>
              <option value="attention">Needs attention</option>
              <option value="restricted">Restricted</option>
              <option value="stopped">Stopped</option>
            </select>
          </label>

          <label>
            <span>From</span>
            <input
              type="date"
              value={filters.from}
              onChange={(event) => updateFilter('from', event.target.value)}
            />
          </label>

          <label>
            <span>To</span>
            <input
              type="date"
              value={filters.to}
              onChange={(event) => updateFilter('to', event.target.value)}
            />
          </label>
        </div>

        <div className="handover-filter-actions">
          <button
            type="button"
            className="secondary-button"
            onClick={() => setFilters(emptyFilters)}
            disabled={!hasFilters}
          >
            Clear filters
          </button>

          <button
            type="button"
            className="secondary-button"
            onClick={load}
            disabled={loading}
          >
            {loading ? 'Refreshing...' : 'Refresh data'}
          </button>
        </div>
      </section>

      <section className="handover-list-panel">
        <div className="handover-section-heading">
          <div>
            <p className="eyebrow">ACTIVE WORKSPACE</p>
            <h2>Shift handover records</h2>
          </div>

          <span className="handover-integrity-label">
            Completed records locked
          </span>
        </div>

        {loadError && <div className="alert error">{loadError}</div>}
        {actionError && <div className="alert error">{actionError}</div>}

        {loading && (
          <div className="handover-empty">
            <span className="spinner" aria-hidden="true" />
            <p>Loading workspace handovers through RLS...</p>
          </div>
        )}

        {!loading && !loadError && items.length === 0 && (
          <div className="handover-empty">
            <strong>No active handovers yet.</strong>
            <p>Create the first shift record for this workspace.</p>
          </div>
        )}

        {!loading &&
          !loadError &&
          items.length > 0 &&
          visibleItems.length === 0 && (
            <div className="handover-empty">
              <strong>No handovers match these filters.</strong>
              <p>Clear or adjust the filters to see other active records.</p>
            </div>
          )}

        {!loading && visibleItems.length > 0 && (
          <div className="handover-list">
            {visibleItems.map((item) => {
              const isEditing = editingId === item.id && editDraft

              return (
                <article
                  className={`handover-card ${
                    item.status === 'completed' ? 'completed' : ''
                  }`}
                  key={item.id}
                >
                  {isEditing ? (
                    <form
                      className="handover-edit-form"
                      onSubmit={(event) => handleEditSave(event, item)}
                    >
                      <div className="handover-edit-heading">
                        <div>
                          <p className="eyebrow">EDIT OPEN HANDOVER</p>
                          <strong>Update operational details</strong>
                        </div>

                        <span>Database audit fields remain protected</span>
                      </div>

                      <div className="handover-form-row two">
                        <label>
                          <span>Date</span>
                          <input
                            type="date"
                            value={editDraft.handoverDate}
                            onChange={(event) =>
                              setEditDraft((current) => ({
                                ...current,
                                handoverDate: event.target.value,
                              }))
                            }
                            required
                          />
                        </label>

                        <label>
                          <span>Shift</span>
                          <select
                            value={editDraft.shiftLabel}
                            onChange={(event) =>
                              setEditDraft((current) => ({
                                ...current,
                                shiftLabel: event.target.value,
                              }))
                            }
                            required
                          >
                            {editShiftOptions.map((shift) => (
                              <option
                                key={shift}
                                value={shift}
                              >
                                {shift}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>

                      <label>
                        <span>Handover title</span>
                        <input
                          type="text"
                          value={editDraft.title}
                          onChange={(event) =>
                            setEditDraft((current) => ({
                              ...current,
                              title: event.target.value,
                            }))
                          }
                          minLength={2}
                          maxLength={160}
                          required
                        />
                      </label>

                      <div className="handover-form-row two">
                        <label>
                          <span>Operational area / location</span>
                          <input
                            type="text"
                            value={editDraft.operationalArea}
                            onChange={(event) =>
                              setEditDraft((current) => ({
                                ...current,
                                operationalArea: event.target.value,
                              }))
                            }
                            maxLength={160}
                          />
                        </label>

                        <label>
                          <span>Shift PIC</span>
                          <input
                            type="text"
                            value={editDraft.shiftPic}
                            onChange={(event) =>
                              setEditDraft((current) => ({
                                ...current,
                                shiftPic: event.target.value,
                              }))
                            }
                            maxLength={160}
                          />
                        </label>
                      </div>

                      <label>
                        <span>Operational condition</span>
                        <select
                          value={editDraft.operationalCondition}
                          onChange={(event) =>
                            setEditDraft((current) => ({
                              ...current,
                              operationalCondition: event.target.value,
                            }))
                          }
                        >
                          <option value="normal">Normal</option>
                          <option value="attention">Needs attention</option>
                          <option value="restricted">Restricted</option>
                          <option value="stopped">Stopped</option>
                        </select>
                      </label>

                      <label>
                        <span>Summary / notes</span>
                        <textarea
                          value={editDraft.summary}
                          onChange={(event) =>
                            setEditDraft((current) => ({
                              ...current,
                              summary: event.target.value,
                            }))
                          }
                          maxLength={8000}
                          rows={4}
                        />
                      </label>

                      <label>
                        <span>Next shift focus</span>
                        <textarea
                          value={editDraft.nextShiftFocus}
                          onChange={(event) =>
                            setEditDraft((current) => ({
                              ...current,
                              nextShiftFocus: event.target.value,
                            }))
                          }
                          maxLength={4000}
                          rows={3}
                        />
                      </label>

                      <label className="handover-critical-toggle compact">
                        <input
                          type="checkbox"
                          checked={editDraft.isCritical}
                          onChange={(event) =>
                            setEditDraft((current) => ({
                              ...current,
                              isCritical: event.target.checked,
                            }))
                          }
                        />
                        <span>
                          <strong>Critical handover</strong>
                          <small>Update operational visibility.</small>
                        </span>
                      </label>

                      <div className="handover-edit-actions">
                        <button
                          type="button"
                          className="secondary-button"
                          onClick={cancelEdit}
                          disabled={editingSaving}
                        >
                          Cancel
                        </button>

                        <button
                          type="submit"
                          className="primary-button"
                          disabled={
                            editingSaving ||
                            !editDraft.title.trim() ||
                            !editDraft.shiftLabel.trim()
                          }
                        >
                          {editingSaving ? 'Saving...' : 'Save changes'}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <>
                      <div className="handover-card-top">
                        <div className="handover-card-title">
                          <div className="handover-card-badges">
                            <span className={`handover-status ${item.status}`}>
                              {item.status}
                            </span>

                            <span
                              className={`handover-condition ${item.operational_condition || 'normal'}`}
                            >
                              {conditionLabel(
                                item.operational_condition || 'normal',
                              )}
                            </span>

                            {item.is_critical && (
                              <span className="handover-critical">Critical</span>
                            )}

                            {item.status === 'completed' && (
                              <span className="handover-content-lock">
                                Content locked
                              </span>
                            )}
                          </div>

                          <h3>{item.title}</h3>

                          <p>
                            {formatDate(item.handover_date)} | {item.shift_label}
                          </p>
                        </div>

                        {canWrite && (
                          <div className="handover-card-actions">
                            {item.status === 'open' && (
                              <button
                                type="button"
                                className="secondary-button"
                                onClick={() => startEdit(item)}
                              >
                                Edit
                              </button>
                            )}

                            <Link
                              className="secondary-button"
                              to={`/app/actions?handover=${item.id}`}
                            >
                              Create action
                            </Link>

                            <button
                              type="button"
                              className="secondary-button"
                              onClick={() => handleStatus(item)}
                            >
                              {item.status === 'completed'
                                ? 'Reopen'
                                : 'Mark complete'}
                            </button>

                            <button
                              type="button"
                              className="danger-ghost-button"
                              onClick={() => handleArchive(item)}
                            >
                              Remove
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="handover-rich-grid">
                        <div>
                          <span>Operational area</span>
                          <strong>{item.operational_area || 'Not specified'}</strong>
                        </div>
                        <div>
                          <span>Shift PIC</span>
                          <strong>{item.shift_pic || 'Not specified'}</strong>
                        </div>
                      </div>

                      {item.summary && (
                        <div className="handover-rich-section">
                          <span>Summary / notes</span>
                          <p className="handover-summary">{item.summary}</p>
                        </div>
                      )}

                      {item.next_shift_focus && (
                        <div className="handover-rich-section focus">
                          <span>Next shift focus</span>
                          <p>{item.next_shift_focus}</p>
                        </div>
                      )}

                      <div className="handover-card-meta">
                        <span>Created {formatDateTime(item.created_at, workspaceSettings?.timezone)}</span>
                        <span>Updated {formatDateTime(item.updated_at, workspaceSettings?.timezone)}</span>

                        {item.completed_at && (
                          <span>
                            Completed {formatDateTime(item.completed_at, workspaceSettings?.timezone)}
                          </span>
                        )}
                      </div>
                    </>
                  )}
                </article>
              )
            })}
          </div>
        )}
      </section>

      <div className="security-note dark-note">
        <strong>Workflow integrity is database-enforced.</strong>
        <span>
          Rich operational fields are locked after completion until Reopen.
          Actions retain immutable source-handover traceability, archived
          records remain audit-safe, and hard DELETE remains unavailable.
        </span>
      </div>
    </section>
  )
}