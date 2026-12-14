import { Link } from 'react-router-dom'
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react'
import { loadWorkspaceSettings } from '../settings/settingsService'
import { useTenant } from '../tenancy/useTenant'
import {
  defaultReportFilters,
  filterReportData,
  getReportMetrics,
  loadReportData,
} from './reportService'
import { exportOperationalReport } from './reportExport'

const emptyData = {
  handovers: [],
  actions: [],
  actionEvents: [],
  safety: [],
  photos: [],
  equipment: [],
}

function humanize(value) {
  if (!value) return ''

  return String(value)
    .replaceAll('_', ' ')
    .replace(/\b\w/g, (character) =>
      character.toUpperCase(),
    )
}

function uniqueValues(rows, field) {
  const unique = new Map()

  for (const row of rows) {
    const value = String(row[field] ?? '').trim()
    const key = value.toLocaleLowerCase()

    if (key && !unique.has(key)) {
      unique.set(key, value)
    }
  }

  return [...unique.values()].sort((a, b) =>
    String(a).localeCompare(String(b)),
  )
}

function dateInTimeZone(timeZone) {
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

function moveDate(dateValue, deltaDays) {
  const date = new Date(
    `${dateValue}T00:00:00Z`,
  )

  date.setUTCDate(
    date.getUTCDate() + deltaDays,
  )

  return date.toISOString().slice(0, 10)
}

function createWorkspaceReportDefaults(settings) {
  if (!settings) {
    return {
      ...defaultReportFilters,
    }
  }

  const requestedDays =
    Number(settings.report_default_period_days)

  const periodDays =
    Number.isInteger(requestedDays) &&
    requestedDays >= 1 &&
    requestedDays <= 365
      ? requestedDays
      : 7

  const to = dateInTimeZone(
    settings.timezone,
  )

  const from = moveDate(
    to,
    -(periodDays - 1),
  )

  return {
    ...defaultReportFilters,
    from,
    to,
  }
}

function FilterOptions({
  values,
  allLabel,
}) {
  return (
    <>
      <option value="all">{allLabel}</option>

      {values.map((value) => (
        <option
          value={value}
          key={value}
        >
          {humanize(value)}
        </option>
      ))}
    </>
  )
}

export default function ReportsPage() {
  const tenant = useTenant()
  const workspaceId = tenant.activeWorkspace?.id

  const [rawData, setRawData] = useState(emptyData)
  const [filters, setFilters] = useState({
    ...defaultReportFilters,
  })

  const [
    workspaceDefaultFilters,
    setWorkspaceDefaultFilters,
  ] = useState({
    ...defaultReportFilters,
  })

  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [exporting, setExporting] = useState(false)
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    if (!workspaceId) return

    setLoading(true)
    setLoadError('')
    setNotice('')

    try {
      const data = await loadReportData(workspaceId)
      setRawData(data)
    } catch (error) {
      setLoadError(
        error.message ||
          'Unable to load operational reporting data.',
      )
    } finally {
      setLoading(false)
    }
  }, [workspaceId])

  const loadConfiguration = useCallback(async () => {
    if (!workspaceId) return

    try {
      const settings =
        await loadWorkspaceSettings(workspaceId)

      const defaults =
        createWorkspaceReportDefaults(settings)

      setWorkspaceDefaultFilters(defaults)
      setFilters(defaults)
    } catch (error) {
      const fallback = {
        ...defaultReportFilters,
      }

      setWorkspaceDefaultFilters(fallback)
      setFilters(fallback)

      setLoadError(
        error.message ||
          'Unable to load workspace reporting defaults.',
      )
    }
  }, [workspaceId])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    loadConfiguration()
  }, [loadConfiguration])

  useEffect(() => {
    const fallback = {
      ...defaultReportFilters,
    }

    setWorkspaceDefaultFilters(fallback)
    setFilters(fallback)
    setNotice('')
  }, [workspaceId])

  const filteredData = useMemo(
    () =>
      filterReportData(
        rawData,
        filters,
      ),
    [filters, rawData],
  )

  const metrics = useMemo(
    () => getReportMetrics(filteredData),
    [filteredData],
  )

  const options = useMemo(
    () => ({
      handoverStatuses:
        uniqueValues(rawData.handovers, 'status'),

      handoverShifts:
        uniqueValues(rawData.handovers, 'shift_label'),

      handoverConditions:
        uniqueValues(
          rawData.handovers,
          'operational_condition',
        ),

      actionStatuses:
        uniqueValues(rawData.actions, 'status'),

      actionPriorities:
        uniqueValues(rawData.actions, 'priority'),

      safetyStatuses:
        uniqueValues(rawData.safety, 'status'),

      safetySeverities:
        uniqueValues(rawData.safety, 'severity'),

      safetyTypes:
        uniqueValues(rawData.safety, 'record_type'),

      equipmentWorkflows:
        uniqueValues(
          rawData.equipment,
          'workflow_status',
        ),

      equipmentConditions:
        uniqueValues(
          rawData.equipment,
          'condition',
        ),
    }),
    [rawData],
  )

  const hasFilters = useMemo(
    () =>
      JSON.stringify(filters) !==
      JSON.stringify(workspaceDefaultFilters),
    [filters, workspaceDefaultFilters],
  )

  const updateFilter = (name, value) => {
    setFilters((current) => ({
      ...current,
      [name]: value,
    }))
  }

  const handleExport = async () => {
    if (!workspaceId || exporting || loading) return

    setExporting(true)
    setNotice('')
    setLoadError('')

    try {
      const filename = await exportOperationalReport({
        data: filteredData,
        filters,
        organizationName:
          tenant.organization?.name ?? '',
        workspaceName:
          tenant.activeWorkspace?.name ?? 'Workspace',
        workspaceCode:
          tenant.activeWorkspace?.code ?? '',
      })

      setNotice(
        `Excel export created: ${filename}`,
      )
    } catch (error) {
      setLoadError(
        error.message ||
          'Unable to create Excel export.',
      )
    } finally {
      setExporting(false)
    }
  }

  return (
    <section className="module-page reports-page">
      <div className="module-heading">
        <div>
          <p className="eyebrow">OPERATIONAL REPORTING</p>

          <h1>Reports</h1>

          <p className="intro">
            Filter operational history across Handovers,
            Outstanding Actions, Safety & Site, Equipment,
            and private photo references, then export the
            exact filtered dataset to an auditable Excel workbook.
          </p>
        </div>

        <Link
          className="module-back-link"
          to="/app/overview"
        >
          &larr; Back to Overview
        </Link>
      </div>

      <div className="report-metrics">
        <article>
          <span>Total operational</span>
          <strong>{metrics.totalOperational}</strong>
        </article>

        <article>
          <span>Handovers</span>
          <strong>{metrics.handovers}</strong>
        </article>

        <article>
          <span>Actions</span>
          <strong>{metrics.actions}</strong>
        </article>

        <article>
          <span>Safety & Site</span>
          <strong>{metrics.safety}</strong>
        </article>

        <article>
          <span>Equipment</span>
          <strong>{metrics.equipment}</strong>
        </article>

        <article>
          <span>Photo references</span>
          <strong>{metrics.photos}</strong>
        </article>
      </div>

      <section className="report-filter-panel">
        <div className="handover-section-heading">
          <div>
            <p className="eyebrow">REPORT SCOPE</p>
            <h2>Filter operational history</h2>
          </div>

          <span>
            {tenant.activeWorkspace.name}
            {tenant.activeWorkspace.code
              ? ` (${tenant.activeWorkspace.code})`
              : ''}
          </span>
        </div>

        <div className="report-global-filters">
          <label className="wide">
            <span>Search across modules</span>

            <input
              type="search"
              value={filters.search}
              onChange={(event) =>
                updateFilter(
                  'search',
                  event.target.value,
                )
              }
              placeholder="Title, area, PIC, asset, notes, source handover..."
            />
          </label>

          <label>
            <span>From</span>

            <input
              type="date"
              value={filters.from}
              onChange={(event) =>
                updateFilter(
                  'from',
                  event.target.value,
                )
              }
            />
          </label>

          <label>
            <span>To</span>

            <input
              type="date"
              value={filters.to}
              onChange={(event) =>
                updateFilter(
                  'to',
                  event.target.value,
                )
              }
            />
          </label>

          <label>
            <span>Critical visibility</span>

            <select
              value={filters.critical}
              onChange={(event) =>
                updateFilter(
                  'critical',
                  event.target.value,
                )
              }
            >
              <option value="all">
                All visibility
              </option>

              <option value="critical">
                Critical only
              </option>

              <option value="standard">
                Non-critical only
              </option>
            </select>
          </label>

          <label className="report-archive-toggle">
            <span>History scope</span>

            <span className="report-checkbox">
              <input
                type="checkbox"
                checked={filters.includeArchived}
                onChange={(event) =>
                  updateFilter(
                    'includeArchived',
                    event.target.checked,
                  )
                }
              />

              <strong>
                Include archived history
              </strong>
            </span>
          </label>
        </div>

        <div className="report-module-filter-grid">
          <article>
            <p className="eyebrow">HANDOVERS</p>

            <label>
              <span>Status</span>

              <select
                value={filters.handoverStatus}
                onChange={(event) =>
                  updateFilter(
                    'handoverStatus',
                    event.target.value,
                  )
                }
              >
                <FilterOptions
                  values={options.handoverStatuses}
                  allLabel="All statuses"
                />
              </select>
            </label>

            <label>
              <span>Shift</span>

              <select
                value={filters.handoverShift}
                onChange={(event) =>
                  updateFilter(
                    'handoverShift',
                    event.target.value,
                  )
                }
              >
                <FilterOptions
                  values={options.handoverShifts}
                  allLabel="All shifts"
                />
              </select>
            </label>

            <label>
              <span>Condition</span>

              <select
                value={filters.handoverCondition}
                onChange={(event) =>
                  updateFilter(
                    'handoverCondition',
                    event.target.value,
                  )
                }
              >
                <FilterOptions
                  values={options.handoverConditions}
                  allLabel="All conditions"
                />
              </select>
            </label>
          </article>

          <article>
            <p className="eyebrow">
              OUTSTANDING ACTIONS
            </p>

            <label>
              <span>Status</span>

              <select
                value={filters.actionStatus}
                onChange={(event) =>
                  updateFilter(
                    'actionStatus',
                    event.target.value,
                  )
                }
              >
                <FilterOptions
                  values={options.actionStatuses}
                  allLabel="All statuses"
                />
              </select>
            </label>

            <label>
              <span>Priority</span>

              <select
                value={filters.actionPriority}
                onChange={(event) =>
                  updateFilter(
                    'actionPriority',
                    event.target.value,
                  )
                }
              >
                <FilterOptions
                  values={options.actionPriorities}
                  allLabel="All priorities"
                />
              </select>
            </label>
          </article>

          <article>
            <p className="eyebrow">SAFETY & SITE</p>

            <label>
              <span>Status</span>

              <select
                value={filters.safetyStatus}
                onChange={(event) =>
                  updateFilter(
                    'safetyStatus',
                    event.target.value,
                  )
                }
              >
                <FilterOptions
                  values={options.safetyStatuses}
                  allLabel="All statuses"
                />
              </select>
            </label>

            <label>
              <span>Severity</span>

              <select
                value={filters.safetySeverity}
                onChange={(event) =>
                  updateFilter(
                    'safetySeverity',
                    event.target.value,
                  )
                }
              >
                <FilterOptions
                  values={options.safetySeverities}
                  allLabel="All severity"
                />
              </select>
            </label>

            <label>
              <span>Record type</span>

              <select
                value={filters.safetyType}
                onChange={(event) =>
                  updateFilter(
                    'safetyType',
                    event.target.value,
                  )
                }
              >
                <FilterOptions
                  values={options.safetyTypes}
                  allLabel="All types"
                />
              </select>
            </label>
          </article>

          <article>
            <p className="eyebrow">EQUIPMENT</p>

            <label>
              <span>Workflow</span>

              <select
                value={filters.equipmentWorkflow}
                onChange={(event) =>
                  updateFilter(
                    'equipmentWorkflow',
                    event.target.value,
                  )
                }
              >
                <FilterOptions
                  values={options.equipmentWorkflows}
                  allLabel="All workflow"
                />
              </select>
            </label>

            <label>
              <span>Condition</span>

              <select
                value={filters.equipmentCondition}
                onChange={(event) =>
                  updateFilter(
                    'equipmentCondition',
                    event.target.value,
                  )
                }
              >
                <FilterOptions
                  values={options.equipmentConditions}
                  allLabel="All conditions"
                />
              </select>
            </label>
          </article>
        </div>

        <div className="report-filter-actions">
          <button
            type="button"
            className="secondary-button"
            disabled={!hasFilters}
            onClick={() =>
              setFilters({
                ...workspaceDefaultFilters,
              })
            }
          >
            Clear all filters
          </button>

          <button
            type="button"
            className="secondary-button"
            disabled={loading}
            onClick={load}
          >
            {loading
              ? 'Refreshing...'
              : 'Refresh report data'}
          </button>
        </div>
      </section>

      <section className="report-risk-panel">
        <div className="handover-section-heading">
          <div>
            <p className="eyebrow">
              FILTERED SUMMARY
            </p>

            <h2>Operational attention snapshot</h2>
          </div>

          <span>
            Current report scope
          </span>
        </div>

        <div className="report-risk-grid">
          <article>
            <span>Open handovers</span>
            <strong>{metrics.openHandovers}</strong>
          </article>

          <article>
            <span>Open actions</span>
            <strong>{metrics.openActions}</strong>
          </article>

          <article>
            <span>Overdue actions</span>
            <strong>{metrics.overdueActions}</strong>
          </article>

          <article>
            <span>Open Safety & Site</span>
            <strong>{metrics.openSafety}</strong>
          </article>

          <article>
            <span>Down equipment</span>
            <strong>{metrics.downEquipment}</strong>
          </article>

          <article>
            <span>Restricted equipment</span>
            <strong>
              {metrics.restrictedEquipment}
            </strong>
          </article>
        </div>
      </section>

      <section className="report-export-panel">
        <div className="handover-section-heading">
          <div>
            <p className="eyebrow">EXCEL EXPORT</p>

            <h2>Auditable multi-sheet workbook</h2>
          </div>

          <span>
            Active workspace only
          </span>
        </div>

        {loadError && (
          <div className="alert error">
            {loadError}
          </div>
        )}

        {notice && (
          <div className="security-note">
            {notice}
          </div>
        )}

        <div className="report-sheet-list">
          <article>
            <strong>Summary</strong>
            <span>
              Report scope, operational KPIs,
              and filtered counts.
            </span>
          </article>

          <article>
            <strong>Handovers</strong>
            <span>
              {filteredData.handovers.length}
              {' '}filtered row(s)
            </span>
          </article>

          <article>
            <strong>Outstanding Actions</strong>
            <span>
              {filteredData.actions.length}
              {' '}filtered row(s)
            </span>
          </article>

          <article>
            <strong>Action Workflow</strong>
            <span>
              {filteredData.actionEvents.length}
              {' '}filtered event(s)
            </span>
          </article>

          <article>
            <strong>Safety & Site</strong>
            <span>
              {filteredData.safety.length}
              {' '}filtered row(s)
            </span>
          </article>

          <article>
            <strong>Equipment</strong>
            <span>
              {filteredData.equipment.length}
              {' '}filtered row(s)
            </span>
          </article>

          <article>
            <strong>Photo References</strong>
            <span>
              {filteredData.photos.length}
              {' '}filtered reference(s)
            </span>
          </article>
        </div>

        <div className="report-export-note">
          <strong>
            Export follows the current Reports filters.
          </strong>

          <span>
            Operational fields appear first in human-readable
            columns. Technical IDs remain at the far right for
            audit traceability. Private photo binaries are not
            embedded; the workbook contains private object
            references and metadata only.
          </span>
        </div>

        <button
          type="button"
          className="primary-button report-export-button"
          disabled={
            loading ||
            exporting ||
            Boolean(loadError)
          }
          onClick={handleExport}
        >
          {exporting
            ? 'Building Excel workbook...'
            : 'Export filtered Excel report'}
        </button>
      </section>

      <div className="security-note dark-note">
        <strong>
          Reporting remains workspace-isolated.
        </strong>

        <span>
          Data is loaded through authenticated Supabase RLS.
          Archived history is included only when explicitly
          selected, and the reporting reader paginates beyond
          the normal single-request row limit.
        </span>
      </div>
    </section>
  )
}
