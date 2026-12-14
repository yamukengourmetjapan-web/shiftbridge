import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { useTenant } from '../tenancy/useTenant'
import { loadWorkspaceSettings } from '../settings/settingsService'
import {
  acknowledgeAction,
  archiveAction,
  carryForwardAction,
  createAction,
  listActionEvents,
  listActions,
  listActionSources,
  setActionStatus,
  updateActionDetails,
} from './actionService'

function formatDate(value) {
  if (!value) return '-'

  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  }).format(new Date(`${value}T00:00:00`))
}

function formatDateTime(value) {
  if (!value) return '-'

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}

function normalize(value) {
  return String(value ?? '').trim().toLowerCase()
}

function isOverdue(action) {
  if (!action.due_date || action.status !== 'open') return false

  const today = new Date()
  const localToday = new Date(
    today.getTime() - today.getTimezoneOffset() * 60_000,
  )
    .toISOString()
    .slice(0, 10)

  return action.due_date < localToday
}

function addDays(value, days) {
  const date = new Date(`${value}T00:00:00`)
  date.setDate(date.getDate() + days)

  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 10)
}

function humanize(value) {
  return String(value ?? '')
    .replaceAll('_', ' ')
    .replace(/\b\w/g, (character) => character.toUpperCase())
}

function eventSummary(event) {
  if (event.event_type === 'carried_forward') {
    return `${event.from_shift_label || 'Previous shift'} → ${
      event.to_shift_label || 'Target shift'
    }`
  }

  return humanize(event.event_type)
}

const emptyFilters = {
  search: '',
  status: 'all',
  priority: 'all',
  critical: 'all',
  owner: 'all',
  targetShift: 'all',
}

export default function ActionsPage() {
  const { user } = useAuth()
  const tenant = useTenant()
  const workspaceId = tenant.activeWorkspace?.id
  const canWrite = tenant.membership?.role !== 'viewer'

  const [searchParams] = useSearchParams()
  const requestedSource = searchParams.get('handover')

  const [items, setItems] = useState([])
  const [sources, setSources] = useState([])
  const [events, setEvents] = useState([])
  const [workspaceSettings, setWorkspaceSettings] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [actionError, setActionError] = useState('')
  const [saving, setSaving] = useState(false)

  const [handoverId, setHandoverId] = useState('')
  const [title, setTitle] = useState('')
  const [details, setDetails] = useState('')
  const [ownerName, setOwnerName] = useState('')
  const [priority, setPriority] = useState('normal')
  const [dueDate, setDueDate] = useState('')
  const [isCritical, setIsCritical] = useState(false)

  const [filters, setFilters] = useState(emptyFilters)
  const [editingId, setEditingId] = useState(null)
  const [editDraft, setEditDraft] = useState(null)
  const [editingSaving, setEditingSaving] = useState(false)
  const [carryingId, setCarryingId] = useState(null)
  const [carryDraft, setCarryDraft] = useState(null)
  const [carrySaving, setCarrySaving] = useState(false)
  const [acknowledgingId, setAcknowledgingId] = useState(null)
  const [acknowledgementDraft, setAcknowledgementDraft] = useState(null)
  const [acknowledgementSaving, setAcknowledgementSaving] = useState(false)

  const load = useCallback(async () => {
    if (!workspaceId) return

    setLoading(true)
    setLoadError('')

    try {
      const [nextActions, nextSources, nextEvents, nextSettings] =
        await Promise.all([
        listActions(workspaceId),
        listActionSources(workspaceId),
        listActionEvents(workspaceId),
        loadWorkspaceSettings(workspaceId),
      ])

      setItems(nextActions)
      setSources(nextSources)
      setEvents(nextEvents)
      setWorkspaceSettings(nextSettings)
    } catch (error) {
      setLoadError(error.message || 'Unable to load outstanding actions.')
    } finally {
      setLoading(false)
    }
  }, [workspaceId])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    setFilters(emptyFilters)
    setEditingId(null)
    setEditDraft(null)
    setCarryingId(null)
    setCarryDraft(null)
    setAcknowledgingId(null)
    setAcknowledgementDraft(null)
    setHandoverId('')
  }, [workspaceId])

  const activeSources = useMemo(
    () => sources.filter((source) => !source.archived_at),
    [sources],
  )

  useEffect(() => {
    if (
      requestedSource &&
      activeSources.some((source) => source.id === requestedSource)
    ) {
      setHandoverId(requestedSource)
    }
  }, [activeSources, requestedSource])

  const sourceMap = useMemo(
    () => new Map(sources.map((source) => [source.id, source])),
    [sources],
  )

  const shiftOptions = useMemo(() => {
    const configured = [
      workspaceSettings?.day_shift_label,
      workspaceSettings?.night_shift_label,
    ]
    const observed = [
      ...sources.map((source) => source.shift_label),
      ...items.map((item) => item.target_shift_label),
    ]

    const uniqueLabels = new Map()

    for (const value of [...configured, ...observed]) {
      const label = String(value ?? '').trim()
      const key = normalize(label)

      if (key && !uniqueLabels.has(key)) {
        uniqueLabels.set(key, label)
      }
    }

    return [...uniqueLabels.values()]
  }, [items, sources, workspaceSettings])

  const eventsByAction = useMemo(() => {
    const grouped = new Map()

    for (const event of events) {
      const current = grouped.get(event.action_id) ?? []
      current.push(event)
      grouped.set(event.action_id, current)
    }

    return grouped
  }, [events])

  const owners = useMemo(
    () =>
      [...new Set(items.map((item) => item.owner_name).filter(Boolean))].sort(
        (a, b) => a.localeCompare(b),
      ),
    [items],
  )

  const metrics = useMemo(() => {
    const open = items.filter((item) => item.status === 'open').length
    const done = items.filter((item) => item.status === 'done').length
    const critical = items.filter(
      (item) => item.status === 'open' && item.is_critical,
    ).length
    const overdue = items.filter(isOverdue).length
    const awaitingAcceptance = items.filter(
      (item) =>
        item.status === 'open' &&
        ['pending', 'disputed'].includes(item.acknowledgement_status),
    ).length

    return {
      total: items.length,
      open,
      done,
      critical,
      overdue,
      awaitingAcceptance,
    }
  }, [items])

  const visibleItems = useMemo(() => {
    const search = normalize(filters.search)

    return items.filter((item) => {
      const source = sourceMap.get(item.handover_id)

      if (filters.status !== 'all' && item.status !== filters.status) {
        return false
      }

      if (filters.priority !== 'all' && item.priority !== filters.priority) {
        return false
      }

      if (filters.critical === 'critical' && !item.is_critical) {
        return false
      }

      if (filters.critical === 'standard' && item.is_critical) {
        return false
      }

      if (filters.owner !== 'all' && item.owner_name !== filters.owner) {
        return false
      }

      if (
        filters.targetShift !== 'all' &&
        item.target_shift_label !== filters.targetShift
      ) {
        return false
      }

      if (search) {
        const haystack = normalize(
          [
            item.title,
            item.details,
            item.owner_name,
            item.priority,
            item.due_date,
            item.target_shift_label,
            item.target_shift_date,
            item.carry_forward_reason,
            item.acknowledgement_status,
            source?.title,
            source?.shift_label,
            source?.operational_area,
          ].join(' '),
        )

        if (!haystack.includes(search)) {
          return false
        }
      }

      return true
    })
  }, [filters, items, sourceMap])

  const hasFilters = useMemo(
    () =>
      Object.entries(filters).some(([key, value]) =>
        key === 'search' ? Boolean(value.trim()) : value !== 'all',
      ),
    [filters],
  )

  const handleCreate = async (event) => {
    event.preventDefault()

    if (
      !workspaceId ||
      !user?.id ||
      !canWrite ||
      !handoverId ||
      !title.trim()
    ) {
      return
    }

    setSaving(true)
    setActionError('')

    try {
      const created = await createAction({
        workspaceId,
        handoverId,
        title,
        details,
        ownerName,
        priority,
        dueDate,
        isCritical,
        userId: user.id,
      })

      setItems((current) => [created, ...current])

      setTitle('')
      setDetails('')
      setOwnerName('')
      setPriority('normal')
      setDueDate('')
      setIsCritical(false)
    } catch (error) {
      setActionError(error.message || 'Unable to create action.')
    } finally {
      setSaving(false)
    }
  }

  const startEdit = (item) => {
    if (!canWrite || item.status !== 'open') return

    setActionError('')
    setCarryingId(null)
    setCarryDraft(null)
    setAcknowledgingId(null)
    setAcknowledgementDraft(null)
    setEditingId(item.id)
    setEditDraft({
      title: item.title,
      details: item.details || '',
      ownerName: item.owner_name || '',
      priority: item.priority,
      dueDate: item.due_date || '',
      isCritical: item.is_critical,
    })
  }

  const cancelEdit = () => {
    setEditingId(null)
    setEditDraft(null)
  }

  const refreshEvents = async () => {
    if (!workspaceId) return

    setEvents(await listActionEvents(workspaceId))
  }

  const handleEditSave = async (event, item) => {
    event.preventDefault()

    if (!workspaceId || !editDraft || !canWrite) return

    setEditingSaving(true)
    setActionError('')

    try {
      const updated = await updateActionDetails({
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
          'Unable to edit action. Done actions must be reopened first.',
      )
    } finally {
      setEditingSaving(false)
    }
  }

  const handleStatus = async (item) => {
    if (!workspaceId || !canWrite) return

    setActionError('')

    const nextStatus = item.status === 'done' ? 'open' : 'done'

    try {
      const updated = await setActionStatus({
        id: item.id,
        workspaceId,
        status: nextStatus,
      })

      setItems((current) =>
        current.map((candidate) =>
          candidate.id === updated.id ? updated : candidate,
        ),
      )

      await refreshEvents()

      if (updated.status === 'done' && editingId === updated.id) {
        setEditingId(null)
        setEditDraft(null)
      }
    } catch (error) {
      setActionError(error.message || 'Unable to update action status.')
    }
  }

  const startCarryForward = (item) => {
    if (!canWrite || item.status !== 'open') return

    const source = sourceMap.get(item.handover_id)
    const currentLabel = item.target_shift_label || source?.shift_label || ''
    const currentDate =
      item.target_shift_date || source?.handover_date ||
      new Date().toISOString().slice(0, 10)
    const currentIndex = shiftOptions.findIndex(
      (label) => normalize(label) === normalize(currentLabel),
    )
    const nextIndex =
      shiftOptions.length > 1
        ? (Math.max(currentIndex, 0) + 1) % shiftOptions.length
        : -1
    const targetShiftLabel =
      nextIndex >= 0 ? shiftOptions[nextIndex] : ''

    const shiftStarts = new Map([
      [
        normalize(workspaceSettings?.day_shift_label),
        workspaceSettings?.day_shift_start,
      ],
      [
        normalize(workspaceSettings?.night_shift_label),
        workspaceSettings?.night_shift_start,
      ],
    ])
    const currentStart = shiftStarts.get(normalize(currentLabel))
    const targetStart = shiftStarts.get(normalize(targetShiftLabel))
    const wrapsToNextDay =
      Boolean(currentStart && targetStart) && targetStart <= currentStart
    const targetShiftDate = wrapsToNextDay
      ? addDays(currentDate, 1)
      : currentDate

    setActionError('')
    setEditingId(null)
    setEditDraft(null)
    setAcknowledgingId(null)
    setAcknowledgementDraft(null)
    setCarryingId(item.id)
    setCarryDraft({
      targetShiftLabel,
      targetShiftDate,
      reason: '',
      ownerName: item.owner_name || '',
      dueDate:
        item.due_date && item.due_date >= targetShiftDate
          ? item.due_date
          : targetShiftDate,
    })
  }

  const cancelCarryForward = () => {
    setCarryingId(null)
    setCarryDraft(null)
  }

  const handleCarryForward = async (event, item) => {
    event.preventDefault()

    if (!carryDraft || !canWrite) return

    setCarrySaving(true)
    setActionError('')

    try {
      const updated = await carryForwardAction({
        id: item.id,
        ...carryDraft,
      })

      setItems((current) =>
        current.map((candidate) =>
          candidate.id === updated.id ? updated : candidate,
        ),
      )
      await refreshEvents()
      cancelCarryForward()
    } catch (error) {
      setActionError(error.message || 'Unable to carry this action forward.')
    } finally {
      setCarrySaving(false)
    }
  }

  const startAcknowledgement = (item) => {
    if (!canWrite || item.status !== 'open') return

    setActionError('')
    setEditingId(null)
    setEditDraft(null)
    setCarryingId(null)
    setCarryDraft(null)
    setAcknowledgingId(item.id)
    setAcknowledgementDraft({
      decision: 'accepted',
      note: '',
      ownerName: item.owner_name || '',
    })
  }

  const cancelAcknowledgement = () => {
    setAcknowledgingId(null)
    setAcknowledgementDraft(null)
  }

  const handleAcknowledgement = async (event, item) => {
    event.preventDefault()

    if (!acknowledgementDraft || !canWrite) return

    setAcknowledgementSaving(true)
    setActionError('')

    try {
      const updated = await acknowledgeAction({
        id: item.id,
        ...acknowledgementDraft,
      })

      setItems((current) =>
        current.map((candidate) =>
          candidate.id === updated.id ? updated : candidate,
        ),
      )
      await refreshEvents()
      cancelAcknowledgement()
    } catch (error) {
      setActionError(error.message || 'Unable to acknowledge this action.')
    } finally {
      setAcknowledgementSaving(false)
    }
  }

  const handleArchive = async (item) => {
    if (!workspaceId || !canWrite) return

    const confirmed = window.confirm(
      `Remove "${item.title}" from active actions? The record remains archived for auditability.`,
    )

    if (!confirmed) return

    setActionError('')

    try {
      await archiveAction({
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
      setActionError(error.message || 'Unable to remove action.')
    }
  }

  const updateFilter = (name, value) => {
    setFilters((current) => ({
      ...current,
      [name]: value,
    }))
  }

  return (
    <section className="module-page actions-page">
      <div className="module-heading">
        <div>
          <p className="eyebrow">ACTION OPERATIONS</p>
          <h1>Outstanding Actions</h1>
          <p className="intro">
            Carry unfinished work into the receiving shift while preserving its
            original handover, accountable PIC, acceptance, due date, and full
            workflow history.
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
          <span>Done</span>
          <strong>{metrics.done}</strong>
        </article>
        <article>
          <span>Critical open</span>
          <strong>{metrics.critical}</strong>
        </article>
        <article>
          <span>Overdue</span>
          <strong>{metrics.overdue}</strong>
        </article>
        <article>
          <span>Awaiting acceptance</span>
          <strong>{metrics.awaitingAcceptance}</strong>
        </article>
      </div>

      <section className="handover-create-panel">
        <div className="handover-section-heading">
          <div>
            <p className="eyebrow">NEW ACTION</p>
            <h2>Create outstanding action</h2>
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
            <span>Viewer role cannot create or modify actions.</span>
          </div>
        )}

        {!loading && activeSources.length === 0 && (
          <div className="security-note">
            <strong>No active source handover</strong>
            <span>
              Create a handover first. Every outstanding action must retain an
              immutable source handover.
            </span>
          </div>
        )}

        {canWrite && activeSources.length > 0 && (
          <form className="handover-form" onSubmit={handleCreate}>
            <label>
              <span>Source handover</span>
              <select
                value={handoverId}
                onChange={(event) => setHandoverId(event.target.value)}
                required
              >
                <option value="">Select source handover</option>

                {activeSources.map((source) => (
                  <option value={source.id} key={source.id}>
                    {formatDate(source.handover_date)} | {source.shift_label} |{' '}
                    {source.title}
                  </option>
                ))}
              </select>
            </label>

            <label>
              <span>Action title</span>
              <input
                type="text"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                minLength={2}
                maxLength={200}
                placeholder="Example: Inspect crusher belt tension before startup"
                required
              />
            </label>

            <label>
              <span>Details / required result</span>
              <textarea
                value={details}
                onChange={(event) => setDetails(event.target.value)}
                maxLength={8000}
                rows={4}
                placeholder="Describe what must be completed, checked, or handed back."
              />
            </label>

            <div className="handover-form-row two">
              <label>
                <span>Owner / PIC</span>
                <input
                  type="text"
                  value={ownerName}
                  onChange={(event) => setOwnerName(event.target.value)}
                  maxLength={160}
                  placeholder="Responsible person or role"
                />
              </label>

              <label>
                <span>Priority</span>
                <select
                  value={priority}
                  onChange={(event) => setPriority(event.target.value)}
                >
                  <option value="low">Low</option>
                  <option value="normal">Normal</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              </label>
            </div>

            <label>
              <span>Due date</span>
              <input
                type="date"
                value={dueDate}
                onChange={(event) => setDueDate(event.target.value)}
              />
            </label>

            <label className="handover-critical-toggle">
              <input
                type="checkbox"
                checked={isCritical}
                onChange={(event) => setIsCritical(event.target.checked)}
              />
              <span>
                <strong>Critical action</strong>
                <small>
                  Highlight this action for higher operational visibility.
                </small>
              </span>
            </label>

            {actionError && <div className="alert error">{actionError}</div>}

            <button
              type="submit"
              className="primary-button"
              disabled={saving || !handoverId || !title.trim()}
            >
              {saving ? 'Creating action...' : 'Create action'}
            </button>
          </form>
        )}
      </section>

      <section className="handover-filter-panel">
        <div className="handover-section-heading">
          <div>
            <p className="eyebrow">FILTERS</p>
            <h2>Find outstanding work</h2>
          </div>

          <div className="handover-filter-summary">
            <strong>
              {visibleItems.length} of {items.length}
            </strong>
            <span>active action(s)</span>
          </div>
        </div>

        <div className="handover-filter-grid">
          <label className="wide">
            <span>Search</span>
            <input
              type="search"
              value={filters.search}
              onChange={(event) => updateFilter('search', event.target.value)}
              placeholder="Action, owner, source handover, area, or priority"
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
              <option value="done">Done</option>
            </select>
          </label>

          <label>
            <span>Priority</span>
            <select
              value={filters.priority}
              onChange={(event) => updateFilter('priority', event.target.value)}
            >
              <option value="all">All priorities</option>
              <option value="low">Low</option>
              <option value="normal">Normal</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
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
            <span>Owner / PIC</span>
            <select
              value={filters.owner}
              onChange={(event) => updateFilter('owner', event.target.value)}
            >
              <option value="all">All owners</option>
              {owners.map((owner) => (
                <option value={owner} key={owner}>
                  {owner}
                </option>
              ))}
            </select>
          </label>

          <label>
            <span>Target shift</span>
            <select
              value={filters.targetShift}
              onChange={(event) =>
                updateFilter('targetShift', event.target.value)
              }
            >
              <option value="all">All target shifts</option>
              {shiftOptions.map((shift) => (
                <option value={shift} key={shift}>
                  {shift}
                </option>
              ))}
            </select>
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
            <h2>Outstanding action register</h2>
          </div>

          <span className="handover-integrity-label">
            Source handover immutable
          </span>
        </div>

        {loadError && <div className="alert error">{loadError}</div>}
        {actionError && <div className="alert error">{actionError}</div>}

        {loading && (
          <div className="handover-empty">
            <span className="spinner" aria-hidden="true" />
            <p>Loading workspace actions through RLS...</p>
          </div>
        )}

        {!loading && !loadError && items.length === 0 && (
          <div className="handover-empty">
            <strong>No active outstanding actions.</strong>
            <p>Create one from an operational handover when work carries over.</p>
          </div>
        )}

        {!loading &&
          !loadError &&
          items.length > 0 &&
          visibleItems.length === 0 && (
            <div className="handover-empty">
              <strong>No actions match these filters.</strong>
              <p>Clear or adjust the filters to see other action records.</p>
            </div>
          )}

        {!loading && visibleItems.length > 0 && (
          <div className="handover-list">
            {visibleItems.map((item) => {
              const source = sourceMap.get(item.handover_id)
              const editing = editingId === item.id && editDraft
              const carrying = carryingId === item.id && carryDraft
              const acknowledging =
                acknowledgingId === item.id && acknowledgementDraft
              const itemEvents = eventsByAction.get(item.id) ?? []
              const acknowledgementBlocksCompletion =
                item.status === 'open' &&
                ['pending', 'disputed'].includes(
                  item.acknowledgement_status,
                )

              return (
                <article
                  className={`handover-card ${
                    item.status === 'done' ? 'completed' : ''
                  }`}
                  key={item.id}
                >
                  {editing ? (
                    <form
                      className="handover-edit-form"
                      onSubmit={(event) => handleEditSave(event, item)}
                    >
                      <div className="handover-edit-heading">
                        <div>
                          <p className="eyebrow">EDIT OPEN ACTION</p>
                          <strong>Update outstanding work</strong>
                        </div>

                        <span>Source handover cannot be changed</span>
                      </div>

                      <label>
                        <span>Action title</span>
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
                          maxLength={200}
                          required
                        />
                      </label>

                      <label>
                        <span>Details / required result</span>
                        <textarea
                          value={editDraft.details}
                          onChange={(event) =>
                            setEditDraft((current) => ({
                              ...current,
                              details: event.target.value,
                            }))
                          }
                          maxLength={8000}
                          rows={4}
                        />
                      </label>

                      <div className="handover-form-row two">
                        <label>
                          <span>Owner / PIC</span>
                          <input
                            type="text"
                            value={editDraft.ownerName}
                            onChange={(event) =>
                              setEditDraft((current) => ({
                                ...current,
                                ownerName: event.target.value,
                              }))
                            }
                            maxLength={160}
                          />
                        </label>

                        <label>
                          <span>Priority</span>
                          <select
                            value={editDraft.priority}
                            onChange={(event) =>
                              setEditDraft((current) => ({
                                ...current,
                                priority: event.target.value,
                              }))
                            }
                          >
                            <option value="low">Low</option>
                            <option value="normal">Normal</option>
                            <option value="high">High</option>
                            <option value="urgent">Urgent</option>
                          </select>
                        </label>
                      </div>

                      <label>
                        <span>Due date</span>
                        <input
                          type="date"
                          value={editDraft.dueDate}
                          onChange={(event) =>
                            setEditDraft((current) => ({
                              ...current,
                              dueDate: event.target.value,
                            }))
                          }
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
                          <strong>Critical action</strong>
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
                          disabled={editingSaving || !editDraft.title.trim()}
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
                            <span
                              className={`handover-status ${
                                item.status === 'done' ? 'completed' : 'open'
                              }`}
                            >
                              {item.status}
                            </span>

                            <span
                              className={`action-priority ${item.priority}`}
                            >
                              {item.priority}
                            </span>

                            {item.target_shift_label && (
                              <span className="action-target-shift">
                                To {item.target_shift_label}
                              </span>
                            )}

                            {item.carry_forward_count > 0 && (
                              <span
                                className={`action-acknowledgement ${item.acknowledgement_status}`}
                              >
                                {humanize(item.acknowledgement_status)}
                              </span>
                            )}

                            {item.is_critical && (
                              <span className="handover-critical">Critical</span>
                            )}

                            {isOverdue(item) && (
                              <span className="action-overdue">Overdue</span>
                            )}

                            {item.status === 'done' && (
                              <span className="handover-content-lock">
                                Content locked
                              </span>
                            )}
                          </div>

                          <h3>{item.title}</h3>

                          <p>
                            Owner: {item.owner_name || 'Unassigned'} | Due:{' '}
                            {item.due_date ? formatDate(item.due_date) : 'No date'}
                          </p>
                        </div>

                        {canWrite && (
                          <div className="handover-card-actions">
                            {item.status === 'open' && (
                              <>
                                <button
                                  type="button"
                                  className="primary-button compact-button"
                                  onClick={() => startCarryForward(item)}
                                >
                                  Carry forward
                                </button>

                                {['pending', 'disputed'].includes(
                                  item.acknowledgement_status,
                                ) && (
                                  <button
                                    type="button"
                                    className="secondary-button"
                                    onClick={() =>
                                      startAcknowledgement(item)
                                    }
                                  >
                                    {item.acknowledgement_status === 'disputed'
                                      ? 'Resolve dispute'
                                      : 'Acknowledge'}
                                  </button>
                                )}

                                <button
                                  type="button"
                                  className="secondary-button"
                                  onClick={() => startEdit(item)}
                                >
                                  Edit
                                </button>
                              </>
                            )}

                            <button
                              type="button"
                              className="secondary-button"
                              onClick={() => handleStatus(item)}
                              disabled={acknowledgementBlocksCompletion}
                              title={
                                acknowledgementBlocksCompletion
                                  ? 'Accept or reassign this carried-forward action before completion.'
                                  : undefined
                              }
                            >
                              {item.status === 'done'
                                ? 'Reopen'
                                : acknowledgementBlocksCompletion
                                  ? 'Accept before done'
                                  : 'Mark done'}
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

                      {carrying && (
                        <form
                          className="action-workflow-panel carry-forward-panel"
                          onSubmit={(event) =>
                            handleCarryForward(event, item)
                          }
                        >
                          <div className="handover-edit-heading">
                            <div>
                              <p className="eyebrow">SHIFT CONTINUITY</p>
                              <strong>Carry this action forward</strong>
                            </div>

                            <span>
                              The source handover and action ID stay unchanged.
                            </span>
                          </div>

                          <div className="handover-form-row two">
                            <label>
                              <span>Receiving shift</span>
                              <select
                                value={carryDraft.targetShiftLabel}
                                onChange={(event) =>
                                  setCarryDraft((current) => ({
                                    ...current,
                                    targetShiftLabel: event.target.value,
                                  }))
                                }
                                required
                              >
                                <option value="">Select receiving shift</option>
                                {shiftOptions.map((shift) => (
                                  <option value={shift} key={shift}>
                                    {shift}
                                  </option>
                                ))}
                              </select>
                            </label>

                            <label>
                              <span>Target shift date</span>
                              <input
                                type="date"
                                value={carryDraft.targetShiftDate}
                                min={
                                  item.target_shift_date ||
                                  source?.handover_date ||
                                  undefined
                                }
                                onChange={(event) =>
                                  setCarryDraft((current) => ({
                                    ...current,
                                    targetShiftDate: event.target.value,
                                  }))
                                }
                                required
                              />
                            </label>
                          </div>

                          <div className="handover-form-row two">
                            <label>
                              <span>Receiving owner / PIC</span>
                              <input
                                type="text"
                                value={carryDraft.ownerName}
                                onChange={(event) =>
                                  setCarryDraft((current) => ({
                                    ...current,
                                    ownerName: event.target.value,
                                  }))
                                }
                                maxLength={160}
                                placeholder="Person, crew, or accountable role"
                                required
                              />
                            </label>

                            <label>
                              <span>Due date</span>
                              <input
                                type="date"
                                value={carryDraft.dueDate}
                                min={carryDraft.targetShiftDate || undefined}
                                onChange={(event) =>
                                  setCarryDraft((current) => ({
                                    ...current,
                                    dueDate: event.target.value,
                                  }))
                                }
                              />
                            </label>
                          </div>

                          <label>
                            <span>Reason still pending</span>
                            <textarea
                              value={carryDraft.reason}
                              onChange={(event) =>
                                setCarryDraft((current) => ({
                                  ...current,
                                  reason: event.target.value,
                                }))
                              }
                              minLength={3}
                              maxLength={2000}
                              rows={3}
                              placeholder="Explain what remains, why it is pending, and any condition the receiving shift must know."
                              required
                            />
                          </label>

                          <div className="handover-edit-actions">
                            <button
                              type="button"
                              className="secondary-button"
                              onClick={cancelCarryForward}
                              disabled={carrySaving}
                            >
                              Cancel
                            </button>

                            <button
                              type="submit"
                              className="primary-button"
                              disabled={
                                carrySaving ||
                                !carryDraft.targetShiftLabel ||
                                !carryDraft.targetShiftDate ||
                                !carryDraft.ownerName.trim() ||
                                carryDraft.reason.trim().length < 3
                              }
                            >
                              {carrySaving
                                ? 'Carrying forward...'
                                : 'Confirm carry forward'}
                            </button>
                          </div>
                        </form>
                      )}

                      {acknowledging && (
                        <form
                          className="action-workflow-panel acknowledgement-panel"
                          onSubmit={(event) =>
                            handleAcknowledgement(event, item)
                          }
                        >
                          <div className="handover-edit-heading">
                            <div>
                              <p className="eyebrow">RECEIVING SHIFT</p>
                              <strong>Acknowledge responsibility</strong>
                            </div>

                            <span>
                              Target: {item.target_shift_label} ·{' '}
                              {formatDate(item.target_shift_date)}
                            </span>
                          </div>

                          <label>
                            <span>Decision</span>
                            <select
                              value={acknowledgementDraft.decision}
                              onChange={(event) =>
                                setAcknowledgementDraft((current) => ({
                                  ...current,
                                  decision: event.target.value,
                                }))
                              }
                            >
                              <option value="accepted">
                                Accept responsibility
                              </option>
                              <option value="reassigned">
                                Accept and reassign PIC
                              </option>
                              <option value="disputed">
                                Dispute / information incomplete
                              </option>
                            </select>
                          </label>

                          {acknowledgementDraft.decision === 'reassigned' && (
                            <label>
                              <span>New owner / PIC</span>
                              <input
                                type="text"
                                value={acknowledgementDraft.ownerName}
                                onChange={(event) =>
                                  setAcknowledgementDraft((current) => ({
                                    ...current,
                                    ownerName: event.target.value,
                                  }))
                                }
                                maxLength={160}
                                required
                              />
                            </label>
                          )}

                          <label>
                            <span>
                              Acknowledgement note
                              {acknowledgementDraft.decision !== 'accepted'
                                ? ' (required)'
                                : ' (optional)'}
                            </span>
                            <textarea
                              value={acknowledgementDraft.note}
                              onChange={(event) =>
                                setAcknowledgementDraft((current) => ({
                                  ...current,
                                  note: event.target.value,
                                }))
                              }
                              maxLength={2000}
                              rows={3}
                              placeholder="Confirm understanding, record missing context, or explain reassignment."
                              required={
                                acknowledgementDraft.decision !== 'accepted'
                              }
                            />
                          </label>

                          <div className="handover-edit-actions">
                            <button
                              type="button"
                              className="secondary-button"
                              onClick={cancelAcknowledgement}
                              disabled={acknowledgementSaving}
                            >
                              Cancel
                            </button>

                            <button
                              type="submit"
                              className="primary-button"
                              disabled={
                                acknowledgementSaving ||
                                (acknowledgementDraft.decision !== 'accepted' &&
                                  !acknowledgementDraft.note.trim()) ||
                                (acknowledgementDraft.decision === 'reassigned' &&
                                  !acknowledgementDraft.ownerName.trim())
                              }
                            >
                              {acknowledgementSaving
                                ? 'Saving acknowledgement...'
                                : 'Confirm acknowledgement'}
                            </button>
                          </div>
                        </form>
                      )}

                      <div className="action-source-card">
                        <div>
                          <span>Source handover</span>
                          <strong>
                            {source?.title || 'Source record unavailable'}
                          </strong>
                        </div>

                        {source && (
                          <div>
                            <span>
                              {formatDate(source.handover_date)} |{' '}
                              {source.shift_label}
                              {source.operational_area
                                ? ` | ${source.operational_area}`
                                : ''}
                            </span>

                            {source.archived_at && (
                              <span className="action-source-archived">
                                Source archived
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      {item.carry_forward_count > 0 && (
                        <section className="action-carry-summary">
                          <div className="action-carry-summary-heading">
                            <div>
                              <span>Current receiving shift</span>
                              <strong>
                                {item.target_shift_label} ·{' '}
                                {formatDate(item.target_shift_date)}
                              </strong>
                            </div>

                            <span
                              className={`action-acknowledgement ${item.acknowledgement_status}`}
                            >
                              {humanize(item.acknowledgement_status)}
                            </span>
                          </div>

                          <div className="action-carry-facts">
                            <span>
                              Receiving PIC:{' '}
                              <strong>{item.owner_name || 'Unassigned'}</strong>
                            </span>
                            <span>
                              Carry count:{' '}
                              <strong>{item.carry_forward_count}</strong>
                            </span>
                            <span>
                              Last carried:{' '}
                              <strong>
                                {formatDateTime(item.last_carried_forward_at)}
                              </strong>
                            </span>
                          </div>

                          <div>
                            <span>Reason still pending</span>
                            <p>{item.carry_forward_reason}</p>
                          </div>

                          {item.acknowledgement_note && (
                            <div>
                              <span>Acknowledgement note</span>
                              <p>{item.acknowledgement_note}</p>
                            </div>
                          )}
                        </section>
                      )}

                      {item.details && (
                        <div className="handover-rich-section">
                          <span>Details / required result</span>
                          <p>{item.details}</p>
                        </div>
                      )}

                      {itemEvents.length > 0 && (
                        <details className="action-history">
                          <summary>
                            Workflow history ({itemEvents.length})
                          </summary>

                          <ol>
                            {itemEvents.map((event) => (
                              <li key={event.id}>
                                <div>
                                  <strong>{eventSummary(event)}</strong>
                                  <span>
                                    {formatDateTime(event.created_at)} ·{' '}
                                    {event.created_by === user?.id
                                      ? 'You'
                                      : 'Team member'}
                                  </span>
                                </div>

                                {(event.to_shift_date || event.owner_name) && (
                                  <p>
                                    {event.to_shift_date
                                      ? `Shift date: ${formatDate(
                                          event.to_shift_date,
                                        )}`
                                      : ''}
                                    {event.to_shift_date && event.owner_name
                                      ? ' · '
                                      : ''}
                                    {event.owner_name
                                      ? `PIC: ${event.owner_name}`
                                      : ''}
                                  </p>
                                )}

                                {(event.reason || event.note) && (
                                  <p>{event.reason || event.note}</p>
                                )}
                              </li>
                            ))}
                          </ol>
                        </details>
                      )}

                      <div className="handover-card-meta">
                        <span>Created {formatDateTime(item.created_at)}</span>
                        <span>Updated {formatDateTime(item.updated_at)}</span>

                        {item.completed_at && (
                          <span>
                            Completed {formatDateTime(item.completed_at)}
                          </span>
                        )}

                        <Link to="/app/handovers">View handovers</Link>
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
        <strong>Outstanding actions remain auditable.</strong>
        <span>
          Workspace and source handover are immutable. Done content requires
          Reopen before editing. Remove is soft archive, and hard DELETE remains
          unavailable.
        </span>
      </div>
    </section>
  )
}
