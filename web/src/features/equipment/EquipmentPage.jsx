import { Link } from 'react-router-dom'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from '../auth/AuthContext'
import { useTenant } from '../tenancy/useTenant'
import {
  archiveEquipmentRecord,
  createEquipmentRecord,
  listEquipmentRecords,
  setEquipmentWorkflow,
  updateEquipmentRecord,
} from './equipmentService'

function getLocalDateTimeInput() {
  const now = new Date()
  const offset = now.getTimezoneOffset() * 60_000

  return new Date(now.getTime() - offset)
    .toISOString()
    .slice(0, 16)
}

function toLocalDateTimeInput(value) {
  if (!value) return getLocalDateTimeInput()

  const date = new Date(value)

  if (Number.isNaN(date.getTime())) {
    return getLocalDateTimeInput()
  }

  const offset = date.getTimezoneOffset() * 60_000

  return new Date(date.getTime() - offset)
    .toISOString()
    .slice(0, 16)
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

function conditionLabel(value) {
  const labels = {
    available: 'Available',
    attention: 'Attention',
    restricted: 'Restricted',
    down: 'Down',
  }

  return labels[value] ?? value
}

const emptyFilters = {
  search: '',
  workflow: 'all',
  condition: 'all',
  critical: 'all',
  asset: 'all',
  area: 'all',
}

export default function EquipmentPage() {
  const { user } = useAuth()
  const tenant = useTenant()

  const workspaceId = tenant.activeWorkspace?.id
  const canWrite = tenant.membership?.role !== 'viewer'

  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [actionError, setActionError] = useState('')
  const [actionNotice, setActionNotice] = useState('')

  const [observedAt, setObservedAt] = useState(getLocalDateTimeInput)
  const [equipmentName, setEquipmentName] = useState('')
  const [assetCode, setAssetCode] = useState('')
  const [equipmentType, setEquipmentType] = useState('')
  const [operationalArea, setOperationalArea] = useState('')
  const [operatorPic, setOperatorPic] = useState('')
  const [condition, setCondition] = useState('available')
  const [notes, setNotes] = useState('')
  const [isCritical, setIsCritical] = useState(false)
  const [saving, setSaving] = useState(false)

  const [filters, setFilters] = useState(emptyFilters)

  const [editingId, setEditingId] = useState(null)
  const [editDraft, setEditDraft] = useState(null)
  const [editingSaving, setEditingSaving] = useState(false)

  const load = useCallback(async () => {
    if (!workspaceId) return

    setLoading(true)
    setLoadError('')

    try {
      const records = await listEquipmentRecords(workspaceId)
      setItems(records)
    } catch (error) {
      setLoadError(error.message || 'Unable to load equipment records.')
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
    setActionError('')
    setActionNotice('')
  }, [workspaceId])

  const metrics = useMemo(() => {
    const active = items.filter(
      (item) => item.workflow_status === 'active',
    ).length

    const restored = items.filter(
      (item) => item.workflow_status === 'restored',
    ).length

    const down = items.filter(
      (item) =>
        item.workflow_status === 'active' &&
        item.condition === 'down',
    ).length

    const restricted = items.filter(
      (item) =>
        item.workflow_status === 'active' &&
        item.condition === 'restricted',
    ).length

    const critical = items.filter(
      (item) =>
        item.workflow_status === 'active' &&
        item.is_critical,
    ).length

    return {
      total: items.length,
      active,
      restored,
      down,
      restricted,
      critical,
    }
  }, [items])

  const assets = useMemo(
    () =>
      [...new Set(items.map((item) => item.asset_code).filter(Boolean))]
        .sort((a, b) => a.localeCompare(b)),
    [items],
  )

  const areas = useMemo(
    () =>
      [...new Set(items.map((item) => item.operational_area).filter(Boolean))]
        .sort((a, b) => a.localeCompare(b)),
    [items],
  )

  const visibleItems = useMemo(() => {
    const search = normalize(filters.search)

    return items.filter((item) => {
      if (
        filters.workflow !== 'all' &&
        item.workflow_status !== filters.workflow
      ) {
        return false
      }

      if (
        filters.condition !== 'all' &&
        item.condition !== filters.condition
      ) {
        return false
      }

      if (filters.critical === 'critical' && !item.is_critical) {
        return false
      }

      if (filters.critical === 'standard' && item.is_critical) {
        return false
      }

      if (
        filters.asset !== 'all' &&
        item.asset_code !== filters.asset
      ) {
        return false
      }

      if (
        filters.area !== 'all' &&
        item.operational_area !== filters.area
      ) {
        return false
      }

      if (search) {
        const haystack = normalize(
          [
            item.equipment_name,
            item.asset_code,
            item.equipment_type,
            item.operational_area,
            item.operator_pic,
            item.condition,
            item.workflow_status,
            item.notes,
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
      Object.entries(filters).some(([key, value]) =>
        key === 'search'
          ? Boolean(value.trim())
          : value !== 'all',
      ),
    [filters],
  )

  const handleCreate = async (event) => {
    event.preventDefault()

    if (
      !workspaceId ||
      !user?.id ||
      !canWrite ||
      !equipmentName.trim()
    ) {
      return
    }

    setSaving(true)
    setActionError('')
    setActionNotice('')

    try {
      const created = await createEquipmentRecord({
        workspaceId,
        observedAt,
        equipmentName,
        assetCode,
        equipmentType,
        operationalArea,
        operatorPic,
        condition,
        notes,
        isCritical,
        userId: user.id,
      })

      setItems((current) => [created, ...current])

      setObservedAt(getLocalDateTimeInput())
      setEquipmentName('')
      setAssetCode('')
      setEquipmentType('')
      setOperationalArea('')
      setOperatorPic('')
      setCondition('available')
      setNotes('')
      setIsCritical(false)

      setActionNotice('Equipment operational status recorded.')
    } catch (error) {
      setActionError(
        error.message || 'Unable to create equipment record.',
      )
    } finally {
      setSaving(false)
    }
  }

  const startEdit = (item) => {
    if (
      !canWrite ||
      item.workflow_status !== 'active'
    ) {
      return
    }

    setActionError('')
    setActionNotice('')
    setEditingId(item.id)

    setEditDraft({
      observedAt: toLocalDateTimeInput(item.observed_at),
      equipmentName: item.equipment_name,
      assetCode: item.asset_code || '',
      equipmentType: item.equipment_type || '',
      operationalArea: item.operational_area || '',
      operatorPic: item.operator_pic || '',
      condition: item.condition,
      notes: item.notes || '',
      isCritical: item.is_critical,
    })
  }

  const cancelEdit = () => {
    setEditingId(null)
    setEditDraft(null)
  }

  const handleEditSave = async (event, item) => {
    event.preventDefault()

    if (
      !workspaceId ||
      !canWrite ||
      !editDraft
    ) {
      return
    }

    setEditingSaving(true)
    setActionError('')
    setActionNotice('')

    try {
      const updated = await updateEquipmentRecord({
        id: item.id,
        workspaceId,
        ...editDraft,
      })

      setItems((current) =>
        current.map((candidate) =>
          candidate.id === updated.id
            ? updated
            : candidate,
        ),
      )

      setEditingId(null)
      setEditDraft(null)
    } catch (error) {
      setActionError(
        error.message ||
          'Unable to edit equipment record. Restored records must be reopened first.',
      )
    } finally {
      setEditingSaving(false)
    }
  }

  const handleWorkflow = async (item) => {
    if (!workspaceId || !canWrite) return

    setActionError('')
    setActionNotice('')

    const workflowStatus =
      item.workflow_status === 'restored'
        ? 'active'
        : 'restored'

    try {
      const updated = await setEquipmentWorkflow({
        id: item.id,
        workspaceId,
        workflowStatus,
      })

      setItems((current) =>
        current.map((candidate) =>
          candidate.id === updated.id
            ? updated
            : candidate,
        ),
      )

      if (
        updated.workflow_status === 'restored' &&
        editingId === updated.id
      ) {
        setEditingId(null)
        setEditDraft(null)
      }
    } catch (error) {
      setActionError(
        error.message || 'Unable to update equipment workflow.',
      )
    }
  }

  const handleArchive = async (item) => {
    if (!workspaceId || !canWrite) return

    const confirmed = window.confirm(
      `Remove "${item.equipment_name}" from the active Equipment register? The record remains archived for auditability.`,
    )

    if (!confirmed) return

    setActionError('')
    setActionNotice('')

    try {
      await archiveEquipmentRecord({
        id: item.id,
        workspaceId,
      })

      setItems((current) =>
        current.filter(
          (candidate) => candidate.id !== item.id,
        ),
      )

      if (editingId === item.id) {
        setEditingId(null)
        setEditDraft(null)
      }

      setActionNotice(
        'Equipment record archived. Audit history retained.',
      )
    } catch (error) {
      setActionError(
        error.message || 'Unable to remove equipment record.',
      )
    }
  }

  const updateFilter = (name, value) => {
    setFilters((current) => ({
      ...current,
      [name]: value,
    }))
  }

  return (
    <section className="module-page equipment-page">
      <div className="module-heading">
        <div>
          <p className="eyebrow">EQUIPMENT OPERATIONS</p>

          <h1>Equipment</h1>

          <p className="intro">
            Record operational equipment conditions with status history,
            restoration workflow, workspace isolation, and audit-safe
            reporting context.
          </p>
        </div>

        <Link
          className="module-back-link"
          to="/app/overview"
        >
          &larr; Back to Overview
        </Link>
      </div>

      <div className="equipment-metrics">
        <article>
          <span>Total records</span>
          <strong>{metrics.total}</strong>
        </article>

        <article>
          <span>Active</span>
          <strong>{metrics.active}</strong>
        </article>

        <article>
          <span>Restored</span>
          <strong>{metrics.restored}</strong>
        </article>

        <article>
          <span>Down active</span>
          <strong>{metrics.down}</strong>
        </article>

        <article>
          <span>Restricted active</span>
          <strong>{metrics.restricted}</strong>
        </article>

        <article>
          <span>Critical active</span>
          <strong>{metrics.critical}</strong>
        </article>
      </div>

      <section className="handover-create-panel">
        <div className="handover-section-heading">
          <div>
            <p className="eyebrow">NEW STATUS RECORD</p>
            <h2>Record equipment condition</h2>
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
            <span>
              Viewer role cannot create or modify Equipment records.
            </span>
          </div>
        )}

        {canWrite && (
          <form
            className="handover-form"
            onSubmit={handleCreate}
          >
            <label>
              <span>Observed date / time</span>

              <input
                type="datetime-local"
                value={observedAt}
                onChange={(event) =>
                  setObservedAt(event.target.value)
                }
                required
              />
            </label>

            <div className="handover-form-row two">
              <label>
                <span>Equipment / asset name</span>

                <input
                  type="text"
                  value={equipmentName}
                  onChange={(event) =>
                    setEquipmentName(event.target.value)
                  }
                  minLength={2}
                  maxLength={160}
                  placeholder="Example: Excavator EX-01"
                  required
                />
              </label>

              <label>
                <span>Asset / unit code</span>

                <input
                  type="text"
                  value={assetCode}
                  onChange={(event) =>
                    setAssetCode(event.target.value)
                  }
                  maxLength={80}
                  placeholder="Example: EX-01"
                />
              </label>
            </div>

            <div className="handover-form-row two">
              <label>
                <span>Equipment type</span>

                <input
                  type="text"
                  value={equipmentType}
                  onChange={(event) =>
                    setEquipmentType(event.target.value)
                  }
                  maxLength={120}
                  placeholder="Example: Excavator"
                />
              </label>

              <label>
                <span>Operational area / location</span>

                <input
                  type="text"
                  value={operationalArea}
                  onChange={(event) =>
                    setOperationalArea(event.target.value)
                  }
                  maxLength={160}
                  placeholder="Example: Pit West"
                />
              </label>
            </div>

            <div className="handover-form-row two">
              <label>
                <span>Operator / PIC</span>

                <input
                  type="text"
                  value={operatorPic}
                  onChange={(event) =>
                    setOperatorPic(event.target.value)
                  }
                  maxLength={160}
                  placeholder="Person or role responsible"
                />
              </label>

              <label>
                <span>Condition</span>

                <select
                  value={condition}
                  onChange={(event) =>
                    setCondition(event.target.value)
                  }
                >
                  <option value="available">Available</option>
                  <option value="attention">Attention</option>
                  <option value="restricted">Restricted</option>
                  <option value="down">Down</option>
                </select>
              </label>
            </div>

            <label>
              <span>Operational notes</span>

              <textarea
                value={notes}
                onChange={(event) =>
                  setNotes(event.target.value)
                }
                rows={4}
                maxLength={10000}
                placeholder="Describe equipment condition, symptoms, restriction, maintenance context, or required follow-up."
              />
            </label>

            <label className="handover-critical-toggle">
              <input
                type="checkbox"
                checked={isCritical}
                onChange={(event) =>
                  setIsCritical(event.target.checked)
                }
              />

              <span>
                <strong>Critical equipment condition</strong>
                <small>
                  Highlight this record for higher operational visibility.
                </small>
              </span>
            </label>

            {actionError && (
              <div className="alert error">{actionError}</div>
            )}

            {actionNotice && (
              <div className="security-note">
                {actionNotice}
              </div>
            )}

            <button
              type="submit"
              className="primary-button"
              disabled={
                saving ||
                !equipmentName.trim()
              }
            >
              {saving
                ? 'Recording status...'
                : 'Record equipment status'}
            </button>
          </form>
        )}
      </section>

      <section className="handover-filter-panel">
        <div className="handover-section-heading">
          <div>
            <p className="eyebrow">FILTERS</p>
            <h2>Find equipment status records</h2>
          </div>

          <div className="handover-filter-summary">
            <strong>
              {visibleItems.length} of {items.length}
            </strong>

            <span>active register record(s)</span>
          </div>
        </div>

        <div className="equipment-filter-grid">
          <label className="wide">
            <span>Search</span>

            <input
              type="search"
              value={filters.search}
              onChange={(event) =>
                updateFilter('search', event.target.value)
              }
              placeholder="Equipment, asset, type, area, PIC, or notes"
            />
          </label>

          <label>
            <span>Workflow</span>

            <select
              value={filters.workflow}
              onChange={(event) =>
                updateFilter('workflow', event.target.value)
              }
            >
              <option value="all">All workflow</option>
              <option value="active">Active</option>
              <option value="restored">Restored</option>
            </select>
          </label>

          <label>
            <span>Condition</span>

            <select
              value={filters.condition}
              onChange={(event) =>
                updateFilter('condition', event.target.value)
              }
            >
              <option value="all">All conditions</option>
              <option value="available">Available</option>
              <option value="attention">Attention</option>
              <option value="restricted">Restricted</option>
              <option value="down">Down</option>
            </select>
          </label>

          <label>
            <span>Critical</span>

            <select
              value={filters.critical}
              onChange={(event) =>
                updateFilter('critical', event.target.value)
              }
            >
              <option value="all">All visibility</option>
              <option value="critical">Critical only</option>
              <option value="standard">Non-critical only</option>
            </select>
          </label>

          <label>
            <span>Asset / unit</span>

            <select
              value={filters.asset}
              onChange={(event) =>
                updateFilter('asset', event.target.value)
              }
            >
              <option value="all">All assets</option>

              {assets.map((asset) => (
                <option value={asset} key={asset}>
                  {asset}
                </option>
              ))}
            </select>
          </label>

          <label>
            <span>Area</span>

            <select
              value={filters.area}
              onChange={(event) =>
                updateFilter('area', event.target.value)
              }
            >
              <option value="all">All areas</option>

              {areas.map((area) => (
                <option value={area} key={area}>
                  {area}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="handover-filter-actions">
          <button
            type="button"
            className="secondary-button"
            disabled={!hasFilters}
            onClick={() =>
              setFilters(emptyFilters)
            }
          >
            Clear filters
          </button>

          <button
            type="button"
            className="secondary-button"
            disabled={loading}
            onClick={load}
          >
            {loading
              ? 'Refreshing...'
              : 'Refresh data'}
          </button>
        </div>
      </section>

      <section className="handover-list-panel">
        <div className="handover-section-heading">
          <div>
            <p className="eyebrow">ACTIVE WORKSPACE</p>
            <h2>Equipment operational register</h2>
          </div>

          <span className="handover-integrity-label">
            Restored records locked
          </span>
        </div>

        {loadError && (
          <div className="alert error">
            {loadError}
          </div>
        )}

        {actionError && (
          <div className="alert error">
            {actionError}
          </div>
        )}

        {actionNotice && (
          <div className="security-note equipment-notice">
            {actionNotice}
          </div>
        )}

        {loading && (
          <div className="handover-empty">
            <span className="spinner" aria-hidden="true" />
            <p>Loading equipment records through RLS...</p>
          </div>
        )}

        {!loading &&
          !loadError &&
          items.length === 0 && (
            <div className="handover-empty">
              <strong>No active Equipment records.</strong>
              <p>
                Record the first operational equipment condition.
              </p>
            </div>
          )}

        {!loading &&
          !loadError &&
          items.length > 0 &&
          visibleItems.length === 0 && (
            <div className="handover-empty">
              <strong>
                No equipment records match these filters.
              </strong>

              <p>
                Clear or adjust the filters to see other records.
              </p>
            </div>
          )}

        {!loading &&
          visibleItems.length > 0 && (
            <div className="handover-list">
              {visibleItems.map((item) => {
                const editing =
                  editingId === item.id &&
                  editDraft

                return (
                  <article
                    className={`handover-card ${
                      item.workflow_status === 'restored'
                        ? 'completed'
                        : ''
                    }`}
                    key={item.id}
                  >
                    {editing ? (
                      <form
                        className="handover-edit-form"
                        onSubmit={(event) =>
                          handleEditSave(event, item)
                        }
                      >
                        <div className="handover-edit-heading">
                          <div>
                            <p className="eyebrow">
                              EDIT ACTIVE STATUS
                            </p>

                            <strong>
                              Update equipment condition
                            </strong>
                          </div>

                          <span>
                            Database audit fields remain protected
                          </span>
                        </div>

                        <label>
                          <span>Observed date / time</span>

                          <input
                            type="datetime-local"
                            value={editDraft.observedAt}
                            onChange={(event) =>
                              setEditDraft((current) => ({
                                ...current,
                                observedAt: event.target.value,
                              }))
                            }
                            required
                          />
                        </label>

                        <div className="handover-form-row two">
                          <label>
                            <span>Equipment / asset name</span>

                            <input
                              type="text"
                              value={editDraft.equipmentName}
                              onChange={(event) =>
                                setEditDraft((current) => ({
                                  ...current,
                                  equipmentName: event.target.value,
                                }))
                              }
                              minLength={2}
                              maxLength={160}
                              required
                            />
                          </label>

                          <label>
                            <span>Asset / unit code</span>

                            <input
                              type="text"
                              value={editDraft.assetCode}
                              onChange={(event) =>
                                setEditDraft((current) => ({
                                  ...current,
                                  assetCode: event.target.value,
                                }))
                              }
                              maxLength={80}
                            />
                          </label>
                        </div>

                        <div className="handover-form-row two">
                          <label>
                            <span>Equipment type</span>

                            <input
                              type="text"
                              value={editDraft.equipmentType}
                              onChange={(event) =>
                                setEditDraft((current) => ({
                                  ...current,
                                  equipmentType: event.target.value,
                                }))
                              }
                              maxLength={120}
                            />
                          </label>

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
                        </div>

                        <div className="handover-form-row two">
                          <label>
                            <span>Operator / PIC</span>

                            <input
                              type="text"
                              value={editDraft.operatorPic}
                              onChange={(event) =>
                                setEditDraft((current) => ({
                                  ...current,
                                  operatorPic: event.target.value,
                                }))
                              }
                              maxLength={160}
                            />
                          </label>

                          <label>
                            <span>Condition</span>

                            <select
                              value={editDraft.condition}
                              onChange={(event) =>
                                setEditDraft((current) => ({
                                  ...current,
                                  condition: event.target.value,
                                }))
                              }
                            >
                              <option value="available">
                                Available
                              </option>

                              <option value="attention">
                                Attention
                              </option>

                              <option value="restricted">
                                Restricted
                              </option>

                              <option value="down">
                                Down
                              </option>
                            </select>
                          </label>
                        </div>

                        <label>
                          <span>Operational notes</span>

                          <textarea
                            value={editDraft.notes}
                            onChange={(event) =>
                              setEditDraft((current) => ({
                                ...current,
                                notes: event.target.value,
                              }))
                            }
                            rows={4}
                            maxLength={10000}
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
                            <strong>
                              Critical equipment condition
                            </strong>

                            <small>
                              Update operational visibility.
                            </small>
                          </span>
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
                              editingSaving ||
                              !editDraft.equipmentName.trim()
                            }
                          >
                            {editingSaving
                              ? 'Saving...'
                              : 'Save changes'}
                          </button>
                        </div>
                      </form>
                    ) : (
                      <>
                        <div className="handover-card-top">
                          <div className="handover-card-title">
                            <div className="handover-card-badges">
                              <span
                                className={`equipment-workflow ${
                                  item.workflow_status
                                }`}
                              >
                                {item.workflow_status}
                              </span>

                              <span
                                className={`equipment-condition ${
                                  item.condition
                                }`}
                              >
                                {conditionLabel(item.condition)}
                              </span>

                              {item.is_critical && (
                                <span className="handover-critical">
                                  Critical
                                </span>
                              )}

                              {item.workflow_status === 'restored' && (
                                <span className="handover-content-lock">
                                  Content locked
                                </span>
                              )}
                            </div>

                            <h3>{item.equipment_name}</h3>

                            <p>
                              {item.asset_code
                                ? `${item.asset_code} | `
                                : ''}

                              {item.equipment_type ||
                                'Equipment type not specified'}
                            </p>
                          </div>

                          {canWrite && (
                            <div className="handover-card-actions">
                              {item.workflow_status === 'active' && (
                                <button
                                  type="button"
                                  className="secondary-button"
                                  onClick={() =>
                                    startEdit(item)
                                  }
                                >
                                  Edit
                                </button>
                              )}

                              <button
                                type="button"
                                className="secondary-button"
                                onClick={() =>
                                  handleWorkflow(item)
                                }
                              >
                                {item.workflow_status === 'restored'
                                  ? 'Reopen'
                                  : 'Mark restored'}
                              </button>

                              <button
                                type="button"
                                className="danger-ghost-button"
                                onClick={() =>
                                  handleArchive(item)
                                }
                              >
                                Remove
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="equipment-detail-grid">
                          <div>
                            <span>Operational area</span>
                            <strong>
                              {item.operational_area ||
                                'Not specified'}
                            </strong>
                          </div>

                          <div>
                            <span>Operator / PIC</span>
                            <strong>
                              {item.operator_pic ||
                                'Not specified'}
                            </strong>
                          </div>

                          <div>
                            <span>Observed</span>
                            <strong>
                              {formatDateTime(item.observed_at)}
                            </strong>
                          </div>
                        </div>

                        {item.notes && (
                          <div className="handover-rich-section">
                            <span>Operational notes</span>
                            <p>{item.notes}</p>
                          </div>
                        )}

                        <div className="handover-card-meta">
                          <span>
                            Created {formatDateTime(item.created_at)}
                          </span>

                          <span>
                            Updated {formatDateTime(item.updated_at)}
                          </span>

                          {item.restored_at && (
                            <span>
                              Restored {formatDateTime(item.restored_at)}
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
        <strong>
          Equipment records preserve operational history.
        </strong>

        <span>
          Restored records remain locked until Reopen, workspace access is
          protected by RLS, removal uses soft archive, and hard DELETE remains
          unavailable.
        </span>
      </div>
    </section>
  )
}