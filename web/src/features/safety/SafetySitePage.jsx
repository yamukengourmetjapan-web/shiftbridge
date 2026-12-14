import { Link } from 'react-router-dom'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from '../auth/AuthContext'
import { useTenant } from '../tenancy/useTenant'
import {
  archiveSafetySitePhoto,
  archiveSafetySiteRecord,
  createSafetySiteRecord,
  listSafetySitePhotos,
  listSafetySiteRecords,
  refreshPhotoSignedUrl,
  setSafetySiteStatus,
  updateSafetySiteRecord,
  uploadSafetySitePhoto,
} from './safetyService'

function getLocalDate() {
  const now = new Date()
  const offset = now.getTimezoneOffset() * 60_000
  return new Date(now.getTime() - offset).toISOString().slice(0, 10)
}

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

function typeLabel(value) {
  return value === 'site_condition'
    ? 'Site Condition'
    : 'Safety Observation'
}

function severityLabel(value) {
  return value.charAt(0).toUpperCase() + value.slice(1)
}

function formatBytes(value) {
  const bytes = Number(value || 0)

  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`

  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

const emptyFilters = {
  search: '',
  type: 'all',
  status: 'all',
  severity: 'all',
  from: '',
  to: '',
}

export default function SafetySitePage() {
  const { user } = useAuth()
  const tenant = useTenant()
  const workspaceId = tenant.activeWorkspace?.id
  const canWrite = tenant.membership?.role !== 'viewer'

  const [records, setRecords] = useState([])
  const [photos, setPhotos] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [actionError, setActionError] = useState('')
  const [actionNotice, setActionNotice] = useState('')

  const [observationDate, setObservationDate] = useState(getLocalDate)
  const [recordType, setRecordType] = useState('safety_observation')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [operationalArea, setOperationalArea] = useState('')
  const [reporterName, setReporterName] = useState('')
  const [severity, setSeverity] = useState('medium')
  const [saving, setSaving] = useState(false)

  const [filters, setFilters] = useState(emptyFilters)

  const [editingId, setEditingId] = useState(null)
  const [editDraft, setEditDraft] = useState(null)
  const [editingSaving, setEditingSaving] = useState(false)

  const [photoDrafts, setPhotoDrafts] = useState({})
  const [uploadingRecordId, setUploadingRecordId] = useState(null)
  const [uploadProgress, setUploadProgress] = useState({})
  const [removingPhotoId, setRemovingPhotoId] = useState(null)

  const [viewingPhoto, setViewingPhoto] = useState(null)

  const load = useCallback(async () => {
    if (!workspaceId) return

    setLoading(true)
    setLoadError('')

    try {
      const [nextRecords, nextPhotos] = await Promise.all([
        listSafetySiteRecords(workspaceId),
        listSafetySitePhotos(workspaceId),
      ])

      setRecords(nextRecords)
      setPhotos(nextPhotos)
    } catch (error) {
      setLoadError(error.message || 'Unable to load Safety & Site data.')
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
    setPhotoDrafts({})
    setUploadProgress({})
    setViewingPhoto(null)
    setActionError('')
    setActionNotice('')
  }, [workspaceId])

  const photoMap = useMemo(() => {
    const map = new Map()

    for (const photo of photos) {
      const current = map.get(photo.safety_site_record_id) ?? []
      current.push(photo)
      map.set(photo.safety_site_record_id, current)
    }

    return map
  }, [photos])

  const metrics = useMemo(() => {
    const open = records.filter((record) => record.status === 'open').length
    const resolved = records.filter(
      (record) => record.status === 'resolved',
    ).length
    const criticalOpen = records.filter(
      (record) =>
        record.status === 'open' && record.severity === 'critical',
    ).length
    const photoCount = photos.length

    return {
      total: records.length,
      open,
      resolved,
      criticalOpen,
      photoCount,
    }
  }, [photos.length, records])

  const visibleRecords = useMemo(() => {
    const search = normalize(filters.search)

    return records.filter((record) => {
      if (filters.type !== 'all' && record.record_type !== filters.type) {
        return false
      }

      if (filters.status !== 'all' && record.status !== filters.status) {
        return false
      }

      if (
        filters.severity !== 'all' &&
        record.severity !== filters.severity
      ) {
        return false
      }

      if (
        filters.from &&
        record.observation_date < filters.from
      ) {
        return false
      }

      if (
        filters.to &&
        record.observation_date > filters.to
      ) {
        return false
      }

      if (search) {
        const haystack = normalize(
          [
            record.title,
            record.description,
            record.operational_area,
            record.reporter_name,
            record.record_type,
            record.severity,
            record.observation_date,
          ].join(' '),
        )

        if (!haystack.includes(search)) {
          return false
        }
      }

      return true
    })
  }, [filters, records])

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

    if (!workspaceId || !user?.id || !canWrite || !title.trim()) return

    setSaving(true)
    setActionError('')
    setActionNotice('')

    try {
      const created = await createSafetySiteRecord({
        workspaceId,
        observationDate,
        recordType,
        title,
        description,
        operationalArea,
        reporterName,
        severity,
        userId: user.id,
      })

      setRecords((current) => [created, ...current])

      setTitle('')
      setDescription('')
      setOperationalArea('')
      setReporterName('')
      setSeverity('medium')

      setActionNotice(
        'Safety & Site record created. Photos can now be attached to the record.',
      )
    } catch (error) {
      setActionError(error.message || 'Unable to create Safety & Site record.')
    } finally {
      setSaving(false)
    }
  }

  const startEdit = (record) => {
    if (!canWrite || record.status !== 'open') return

    setActionError('')
    setActionNotice('')
    setEditingId(record.id)

    setEditDraft({
      observationDate: record.observation_date,
      recordType: record.record_type,
      title: record.title,
      description: record.description || '',
      operationalArea: record.operational_area || '',
      reporterName: record.reporter_name || '',
      severity: record.severity,
    })
  }

  const cancelEdit = () => {
    setEditingId(null)
    setEditDraft(null)
  }

  const handleEditSave = async (event, record) => {
    event.preventDefault()

    if (!workspaceId || !canWrite || !editDraft) return

    setEditingSaving(true)
    setActionError('')
    setActionNotice('')

    try {
      const updated = await updateSafetySiteRecord({
        id: record.id,
        workspaceId,
        ...editDraft,
      })

      setRecords((current) =>
        current.map((candidate) =>
          candidate.id === updated.id ? updated : candidate,
        ),
      )

      setEditingId(null)
      setEditDraft(null)
    } catch (error) {
      setActionError(
        error.message ||
          'Unable to edit record. Resolved records must be reopened first.',
      )
    } finally {
      setEditingSaving(false)
    }
  }

  const handleStatus = async (record) => {
    if (!workspaceId || !canWrite) return

    setActionError('')
    setActionNotice('')

    const nextStatus = record.status === 'resolved' ? 'open' : 'resolved'

    try {
      const updated = await setSafetySiteStatus({
        id: record.id,
        workspaceId,
        status: nextStatus,
      })

      setRecords((current) =>
        current.map((candidate) =>
          candidate.id === updated.id ? updated : candidate,
        ),
      )

      if (updated.status === 'resolved' && editingId === updated.id) {
        setEditingId(null)
        setEditDraft(null)
      }
    } catch (error) {
      setActionError(error.message || 'Unable to update record status.')
    }
  }

  const setPhotoDraft = (recordId, file) => {
    setPhotoDrafts((current) => ({
      ...current,
      [recordId]: file ?? null,
    }))
  }

  const handleUploadPhoto = async (record) => {
    const file = photoDrafts[record.id]

    if (!workspaceId || !user?.id || !canWrite || !file) return

    setUploadingRecordId(record.id)
    setUploadProgress((current) => ({
      ...current,
      [record.id]: 0,
    }))
    setActionError('')
    setActionNotice('')

    try {
      const uploaded = await uploadSafetySitePhoto({
        workspaceId,
        recordId: record.id,
        file,
        userId: user.id,
        onProgress: (percentage) => {
          setUploadProgress((current) => ({
            ...current,
            [record.id]: percentage,
          }))
        },
      })

      setPhotos((current) => [...current, uploaded])

      setPhotoDrafts((current) => ({
        ...current,
        [record.id]: null,
      }))

      const input = document.getElementById(`safety-photo-${record.id}`)
      if (input) input.value = ''

      setActionNotice('Photo uploaded securely to private storage.')
    } catch (error) {
      setActionError(error.message || 'Unable to upload photo.')
    } finally {
      setUploadingRecordId(null)

      setUploadProgress((current) => {
        const next = { ...current }
        delete next[record.id]
        return next
      })
    }
  }

  const handleViewPhoto = async (photo) => {
    setActionError('')

    try {
      let candidate = photo

      if (!candidate.signed_url) {
        candidate = await refreshPhotoSignedUrl(photo)

        setPhotos((current) =>
          current.map((item) =>
            item.id === candidate.id ? candidate : item,
          ),
        )
      }

      if (!candidate.signed_url) {
        throw new Error(
          candidate.signed_url_error || 'Unable to create secure photo link.',
        )
      }

      setViewingPhoto(candidate)
    } catch (error) {
      setActionError(error.message || 'Unable to open photo.')
    }
  }

  const handleRemovePhoto = async (record, photo) => {
    if (!workspaceId || !canWrite || record.status !== 'open') return

    const confirmed = window.confirm(
      `Remove photo "${photo.original_name}"? The photo metadata remains archived for auditability.`,
    )

    if (!confirmed) return

    setRemovingPhotoId(photo.id)
    setActionError('')
    setActionNotice('')

    try {
      const result = await archiveSafetySitePhoto({
        id: photo.id,
        workspaceId,
        objectPath: photo.object_path,
      })

      setPhotos((current) =>
        current.filter((candidate) => candidate.id !== photo.id),
      )

      if (viewingPhoto?.id === photo.id) {
        setViewingPhoto(null)
      }

      if (result.cleanupError) {
        setActionNotice(
          'Photo removed from active records. Storage cleanup can be retried later.',
        )
      } else {
        setActionNotice(
          'Photo removed. Audit metadata retained and private object cleaned.',
        )
      }
    } catch (error) {
      setActionError(
        error.message ||
          'Unable to remove photo. Resolved records must be reopened first.',
      )
    } finally {
      setRemovingPhotoId(null)
    }
  }

  const handleArchiveRecord = async (record) => {
    if (!workspaceId || !canWrite) return

    const recordPhotos = photoMap.get(record.id) ?? []

    if (record.status !== 'open') {
      setActionError(
        'Reopen the record before removing it so active photo attachments can be safely handled.',
      )
      return
    }

    const confirmed = window.confirm(
      `Remove "${record.title}" from active Safety & Site records? The operational record remains archived for auditability.`,
    )

    if (!confirmed) return

    setActionError('')
    setActionNotice('')

    try {
      for (const photo of recordPhotos) {
        await archiveSafetySitePhoto({
          id: photo.id,
          workspaceId,
          objectPath: photo.object_path,
        })
      }

      await archiveSafetySiteRecord({
        id: record.id,
        workspaceId,
      })

      setRecords((current) =>
        current.filter((candidate) => candidate.id !== record.id),
      )

      setPhotos((current) =>
        current.filter(
          (candidate) => candidate.safety_site_record_id !== record.id,
        ),
      )

      setActionNotice(
        'Safety & Site record archived. Photo metadata remains auditable.',
      )
    } catch (error) {
      setActionError(error.message || 'Unable to remove Safety & Site record.')
    }
  }

  const updateFilter = (name, value) => {
    setFilters((current) => ({
      ...current,
      [name]: value,
    }))
  }

  return (
    <section className="module-page safety-page">
      <div className="module-heading">
        <div>
          <p className="eyebrow">SAFETY OPERATIONS</p>
          <h1>Safety & Site</h1>
          <p className="intro">
            Record safety observations and site conditions with controlled
            workflow, workspace isolation, and private photo evidence.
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
          <span>Resolved</span>
          <strong>{metrics.resolved}</strong>
        </article>

        <article>
          <span>Critical open</span>
          <strong>{metrics.criticalOpen}</strong>
        </article>

        <article>
          <span>Active photos</span>
          <strong>{metrics.photoCount}</strong>
        </article>
      </div>

      <section className="handover-create-panel">
        <div className="handover-section-heading">
          <div>
            <p className="eyebrow">NEW RECORD</p>
            <h2>Create Safety & Site record</h2>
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
            <span>Viewer role cannot create or modify Safety & Site data.</span>
          </div>
        )}

        {canWrite && (
          <form className="handover-form" onSubmit={handleCreate}>
            <div className="handover-form-row two">
              <label>
                <span>Date</span>
                <input
                  type="date"
                  value={observationDate}
                  onChange={(event) =>
                    setObservationDate(event.target.value)
                  }
                  required
                />
              </label>

              <label>
                <span>Record type</span>
                <select
                  value={recordType}
                  onChange={(event) => setRecordType(event.target.value)}
                >
                  <option value="safety_observation">
                    Safety Observation
                  </option>
                  <option value="site_condition">
                    Site Condition
                  </option>
                </select>
              </label>
            </div>

            <label>
              <span>Title</span>
              <input
                type="text"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                minLength={2}
                maxLength={200}
                placeholder="Example: Oil spill near workshop access"
                required
              />
            </label>

            <div className="handover-form-row two">
              <label>
                <span>Operational area / location</span>
                <input
                  type="text"
                  value={operationalArea}
                  onChange={(event) =>
                    setOperationalArea(event.target.value)
                  }
                  maxLength={160}
                  placeholder="Example: Workshop access"
                />
              </label>

              <label>
                <span>Reporter / PIC</span>
                <input
                  type="text"
                  value={reporterName}
                  onChange={(event) => setReporterName(event.target.value)}
                  maxLength={160}
                  placeholder="Person or role reporting the condition"
                />
              </label>
            </div>

            <label>
              <span>Severity</span>
              <select
                value={severity}
                onChange={(event) => setSeverity(event.target.value)}
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </label>

            <label>
              <span>Description / observation</span>
              <textarea
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                rows={4}
                maxLength={10000}
                placeholder="Describe the condition, risk, immediate control, or important site context."
              />
            </label>

            {actionError && <div className="alert error">{actionError}</div>}
            {actionNotice && (
              <div className="security-note">{actionNotice}</div>
            )}

            <button
              type="submit"
              className="primary-button"
              disabled={saving || !title.trim()}
            >
              {saving ? 'Creating record...' : 'Create record'}
            </button>
          </form>
        )}
      </section>

      <section className="handover-filter-panel">
        <div className="handover-section-heading">
          <div>
            <p className="eyebrow">FILTERS</p>
            <h2>Find Safety & Site records</h2>
          </div>

          <div className="handover-filter-summary">
            <strong>
              {visibleRecords.length} of {records.length}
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
              onChange={(event) =>
                updateFilter('search', event.target.value)
              }
              placeholder="Title, description, area, reporter, or severity"
            />
          </label>

          <label>
            <span>Type</span>
            <select
              value={filters.type}
              onChange={(event) =>
                updateFilter('type', event.target.value)
              }
            >
              <option value="all">All types</option>
              <option value="safety_observation">
                Safety Observation
              </option>
              <option value="site_condition">
                Site Condition
              </option>
            </select>
          </label>

          <label>
            <span>Status</span>
            <select
              value={filters.status}
              onChange={(event) =>
                updateFilter('status', event.target.value)
              }
            >
              <option value="all">All statuses</option>
              <option value="open">Open</option>
              <option value="resolved">Resolved</option>
            </select>
          </label>

          <label>
            <span>Severity</span>
            <select
              value={filters.severity}
              onChange={(event) =>
                updateFilter('severity', event.target.value)
              }
            >
              <option value="all">All severity</option>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="critical">Critical</option>
            </select>
          </label>

          <label>
            <span>From</span>
            <input
              type="date"
              value={filters.from}
              onChange={(event) =>
                updateFilter('from', event.target.value)
              }
            />
          </label>

          <label>
            <span>To</span>
            <input
              type="date"
              value={filters.to}
              onChange={(event) =>
                updateFilter('to', event.target.value)
              }
            />
          </label>
        </div>

        <div className="handover-filter-actions">
          <button
            type="button"
            className="secondary-button"
            disabled={!hasFilters}
            onClick={() => setFilters(emptyFilters)}
          >
            Clear filters
          </button>

          <button
            type="button"
            className="secondary-button"
            disabled={loading}
            onClick={load}
          >
            {loading ? 'Refreshing...' : 'Refresh data'}
          </button>
        </div>
      </section>

      <section className="handover-list-panel">
        <div className="handover-section-heading">
          <div>
            <p className="eyebrow">ACTIVE WORKSPACE</p>
            <h2>Safety & Site register</h2>
          </div>

          <span className="handover-integrity-label">
            Resolved records locked
          </span>
        </div>

        {loadError && <div className="alert error">{loadError}</div>}
        {actionError && <div className="alert error">{actionError}</div>}

        {actionNotice && (
          <div className="security-note safety-notice">
            {actionNotice}
          </div>
        )}

        {loading && (
          <div className="handover-empty">
            <span className="spinner" aria-hidden="true" />
            <p>Loading Safety & Site records through RLS...</p>
          </div>
        )}

        {!loading && !loadError && records.length === 0 && (
          <div className="handover-empty">
            <strong>No active Safety & Site records.</strong>
            <p>Create the first observation or site condition.</p>
          </div>
        )}

        {!loading &&
          !loadError &&
          records.length > 0 &&
          visibleRecords.length === 0 && (
            <div className="handover-empty">
              <strong>No records match these filters.</strong>
              <p>Clear or adjust the filters to see other records.</p>
            </div>
          )}

        {!loading && visibleRecords.length > 0 && (
          <div className="handover-list">
            {visibleRecords.map((record) => {
              const editing = editingId === record.id && editDraft
              const recordPhotos = photoMap.get(record.id) ?? []

              return (
                <article
                  className={`handover-card ${
                    record.status === 'resolved' ? 'completed' : ''
                  }`}
                  key={record.id}
                >
                  {editing ? (
                    <form
                      className="handover-edit-form"
                      onSubmit={(event) =>
                        handleEditSave(event, record)
                      }
                    >
                      <div className="handover-edit-heading">
                        <div>
                          <p className="eyebrow">EDIT OPEN RECORD</p>
                          <strong>Update Safety & Site details</strong>
                        </div>

                        <span>Database audit fields remain protected</span>
                      </div>

                      <div className="handover-form-row two">
                        <label>
                          <span>Date</span>
                          <input
                            type="date"
                            value={editDraft.observationDate}
                            onChange={(event) =>
                              setEditDraft((current) => ({
                                ...current,
                                observationDate: event.target.value,
                              }))
                            }
                            required
                          />
                        </label>

                        <label>
                          <span>Record type</span>
                          <select
                            value={editDraft.recordType}
                            onChange={(event) =>
                              setEditDraft((current) => ({
                                ...current,
                                recordType: event.target.value,
                              }))
                            }
                          >
                            <option value="safety_observation">
                              Safety Observation
                            </option>
                            <option value="site_condition">
                              Site Condition
                            </option>
                          </select>
                        </label>
                      </div>

                      <label>
                        <span>Title</span>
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
                          <span>Reporter / PIC</span>
                          <input
                            type="text"
                            value={editDraft.reporterName}
                            onChange={(event) =>
                              setEditDraft((current) => ({
                                ...current,
                                reporterName: event.target.value,
                              }))
                            }
                            maxLength={160}
                          />
                        </label>
                      </div>

                      <label>
                        <span>Severity</span>
                        <select
                          value={editDraft.severity}
                          onChange={(event) =>
                            setEditDraft((current) => ({
                              ...current,
                              severity: event.target.value,
                            }))
                          }
                        >
                          <option value="low">Low</option>
                          <option value="medium">Medium</option>
                          <option value="high">High</option>
                          <option value="critical">Critical</option>
                        </select>
                      </label>

                      <label>
                        <span>Description / observation</span>
                        <textarea
                          value={editDraft.description}
                          onChange={(event) =>
                            setEditDraft((current) => ({
                              ...current,
                              description: event.target.value,
                            }))
                          }
                          rows={4}
                          maxLength={10000}
                        />
                      </label>

                      <div className="handover-edit-actions">
                        <button
                          type="button"
                          className="secondary-button"
                          disabled={editingSaving}
                          onClick={cancelEdit}
                        >
                          Cancel
                        </button>

                        <button
                          type="submit"
                          className="primary-button"
                          disabled={
                            editingSaving || !editDraft.title.trim()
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
                            <span
                              className={`handover-status ${
                                record.status === 'resolved'
                                  ? 'completed'
                                  : 'open'
                              }`}
                            >
                              {record.status}
                            </span>

                            <span className="safety-type-badge">
                              {typeLabel(record.record_type)}
                            </span>

                            <span
                              className={`safety-severity ${record.severity}`}
                            >
                              {severityLabel(record.severity)}
                            </span>

                            {record.status === 'resolved' && (
                              <span className="handover-content-lock">
                                Content locked
                              </span>
                            )}
                          </div>

                          <h3>{record.title}</h3>

                          <p>
                            {formatDate(record.observation_date)}
                            {record.operational_area
                              ? ` | ${record.operational_area}`
                              : ''}
                          </p>
                        </div>

                        {canWrite && (
                          <div className="handover-card-actions">
                            {record.status === 'open' && (
                              <button
                                type="button"
                                className="secondary-button"
                                onClick={() => startEdit(record)}
                              >
                                Edit
                              </button>
                            )}

                            <button
                              type="button"
                              className="secondary-button"
                              onClick={() => handleStatus(record)}
                            >
                              {record.status === 'resolved'
                                ? 'Reopen'
                                : 'Mark resolved'}
                            </button>

                            <button
                              type="button"
                              className="danger-ghost-button"
                              onClick={() =>
                                handleArchiveRecord(record)
                              }
                            >
                              Remove
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="handover-rich-grid">
                        <div>
                          <span>Reporter / PIC</span>
                          <strong>
                            {record.reporter_name || 'Not specified'}
                          </strong>
                        </div>

                        <div>
                          <span>Photo evidence</span>
                          <strong>
                            {recordPhotos.length} active photo(s)
                          </strong>
                        </div>
                      </div>

                      {record.description && (
                        <div className="handover-rich-section">
                          <span>Description / observation</span>
                          <p>{record.description}</p>
                        </div>
                      )}

                      <section className="safety-photo-section">
                        <div className="safety-photo-heading">
                          <div>
                            <span>PHOTO EVIDENCE</span>
                            <strong>Private workspace attachments</strong>
                          </div>

                          <small>
                            JPEG / PNG / WebP, maximum 10 MB
                          </small>
                        </div>

                        {recordPhotos.length > 0 && (
                          <div className="safety-photo-grid">
                            {recordPhotos.map((photo) => (
                              <article
                                className="safety-photo-card"
                                key={photo.id}
                              >
                                <button
                                  type="button"
                                  className="safety-photo-preview"
                                  onClick={() =>
                                    handleViewPhoto(photo)
                                  }
                                >
                                  {photo.signed_url ? (
                                    <img
                                      src={photo.signed_url}
                                      alt={photo.original_name}
                                    />
                                  ) : (
                                    <span>
                                      Secure preview unavailable
                                    </span>
                                  )}
                                </button>

                                <div className="safety-photo-info">
                                  <strong>{photo.original_name}</strong>
                                  <span>{formatBytes(photo.file_size)}</span>

                                  <div className="safety-photo-actions">
                                    <button
                                      type="button"
                                      className="secondary-button"
                                      onClick={() =>
                                        handleViewPhoto(photo)
                                      }
                                    >
                                      View
                                    </button>

                                    {canWrite &&
                                      record.status === 'open' && (
                                        <button
                                          type="button"
                                          className="danger-ghost-button"
                                          disabled={
                                            removingPhotoId === photo.id
                                          }
                                          onClick={() =>
                                            handleRemovePhoto(
                                              record,
                                              photo,
                                            )
                                          }
                                        >
                                          {removingPhotoId === photo.id
                                            ? 'Removing...'
                                            : 'Remove'}
                                        </button>
                                      )}
                                  </div>
                                </div>
                              </article>
                            ))}
                          </div>
                        )}

                        {recordPhotos.length === 0 && (
                          <div className="safety-photo-empty">
                            No photo evidence attached.
                          </div>
                        )}

                        {canWrite && record.status === 'open' && (
                          <div className="safety-photo-upload-wrap">
                            <div className="safety-photo-upload">
                              <input
                                id={`safety-photo-${record.id}`}
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                                disabled={uploadingRecordId === record.id}
                                onChange={(event) =>
                                  setPhotoDraft(
                                    record.id,
                                    event.target.files?.[0] ?? null,
                                  )
                                }
                              />

                              <button
                                type="button"
                                className="secondary-button"
                                disabled={
                                  !photoDrafts[record.id] ||
                                  uploadingRecordId === record.id
                                }
                                onClick={() =>
                                  handleUploadPhoto(record)
                                }
                              >
                                {uploadingRecordId === record.id
                                  ? `Uploading ${uploadProgress[record.id] ?? 0}%`
                                  : 'Upload photo'}
                              </button>
                            </div>

                            {uploadingRecordId === record.id && (
                              <div
                                className="safety-upload-progress"
                                aria-live="polite"
                              >
                                <div className="safety-upload-progress-heading">
                                  <strong>
                                    Uploading photo securely
                                  </strong>

                                  <span>
                                    {uploadProgress[record.id] ?? 0}%
                                  </span>
                                </div>

                                <progress
                                  max="100"
                                  value={uploadProgress[record.id] ?? 0}
                                >
                                  {uploadProgress[record.id] ?? 0}%
                                </progress>

                                <small>
                                  Keep this page open until the upload finishes.
                                </small>
                              </div>
                            )}
                          </div>
                        )}

                        {record.status === 'resolved' && (
                          <div className="security-note compact-note">
                            <strong>Photo changes locked</strong>
                            <span>
                              Reopen this record before adding or removing
                              evidence.
                            </span>
                          </div>
                        )}
                      </section>

                      <div className="handover-card-meta">
                        <span>
                          Created {formatDateTime(record.created_at)}
                        </span>

                        <span>
                          Updated {formatDateTime(record.updated_at)}
                        </span>

                        {record.resolved_at && (
                          <span>
                            Resolved {formatDateTime(record.resolved_at)}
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
        <strong>Photo evidence is private and workspace-bound.</strong>
        <span>
          Browser clients receive temporary signed access only. Active photo
          metadata remains protected by RLS, removal uses audit-safe archive,
          and hard DELETE of operational metadata remains unavailable.
        </span>
      </div>

      {viewingPhoto && (
        <div
          className="safety-photo-modal"
          role="presentation"
          onClick={() => setViewingPhoto(null)}
        >
          <div
            className="safety-photo-modal-card"
            role="dialog"
            aria-modal="true"
            aria-label="Safety photo viewer"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="safety-photo-modal-heading">
              <div>
                <strong>{viewingPhoto.original_name}</strong>
                <span>{formatBytes(viewingPhoto.file_size)}</span>
              </div>

              <button
                type="button"
                className="secondary-button"
                onClick={() => setViewingPhoto(null)}
              >
                Close
              </button>
            </div>

            <img
              src={viewingPhoto.signed_url}
              alt={viewingPhoto.original_name}
            />
          </div>
        </div>
      )}
    </section>
  )
}