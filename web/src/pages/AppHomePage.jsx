import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react'
import { Link } from 'react-router-dom'
import { useTenant } from '../features/tenancy/useTenant'
import {
  defaultReportFilters,
  filterReportData,
  getReportMetrics,
  loadReportData,
} from '../features/reports/reportService'

const emptyData = {
  handovers: [],
  actions: [],
  safety: [],
  photos: [],
  equipment: [],
}

function formatDateTime(value) {
  if (!value) return 'No timestamp'

  const date = new Date(value)

  if (Number.isNaN(date.getTime())) {
    return String(value)
  }

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}

function localDateOnly() {
  const now = new Date()
  const offset = now.getTimezoneOffset() * 60_000

  return new Date(now.getTime() - offset)
    .toISOString()
    .slice(0, 10)
}

function normalize(value) {
  return String(value ?? '').trim().toLowerCase()
}

function AttentionCard({
  eyebrow,
  title,
  count,
  items,
  emptyText,
  link,
  linkLabel,
}) {
  return (
    <article className="overview-attention-card">
      <div className="overview-attention-header">
        <div>
          <p className="eyebrow">{eyebrow}</p>
          <h3>{title}</h3>
        </div>

        <strong className="overview-attention-count">
          {count}
        </strong>
      </div>

      {items.length > 0 ? (
        <div className="overview-attention-list">
          {items.slice(0, 3).map((item) => (
            <div
              className="overview-attention-row"
              key={item.id}
            >
              <div>
                <strong>{item.title}</strong>

                {item.meta && (
                  <span>{item.meta}</span>
                )}
              </div>

              {item.badge && (
                <span className="overview-attention-badge">
                  {item.badge}
                </span>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="overview-empty-state">
          {emptyText}
        </div>
      )}

      <Link
        className="overview-card-link"
        to={link}
      >
        {linkLabel}
      </Link>
    </article>
  )
}

export default function AppHomePage() {
  const tenant = useTenant()
  const workspaceId = tenant.activeWorkspace?.id

  const [rawData, setRawData] = useState(emptyData)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  const load = useCallback(async () => {
    if (!workspaceId) return

    setLoading(true)
    setLoadError('')

    try {
      const data = await loadReportData(workspaceId)
      setRawData(data)
    } catch (error) {
      setLoadError(
        error.message ||
          'Unable to load operational overview.',
      )
    } finally {
      setLoading(false)
    }
  }, [workspaceId])

  useEffect(() => {
    load()
  }, [load])

  const currentData = useMemo(
    () =>
      filterReportData(
        rawData,
        defaultReportFilters,
      ),
    [rawData],
  )

  const metrics = useMemo(
    () => getReportMetrics(currentData),
    [currentData],
  )

  const attention = useMemo(() => {
    const today = localDateOnly()

    const handovers = currentData.handovers
      .filter((record) => {
        if (record.status !== 'open') return false

        const condition = normalize(
          record.operational_condition,
        )

        return (
          record.is_critical ||
          condition === 'restricted' ||
          condition === 'stopped'
        )
      })
      .map((record) => ({
        id: record.id,
        title: record.title,
        meta: [
          record.shift_label,
          record.operational_area,
        ]
          .filter(Boolean)
          .join(' | '),
        badge: record.is_critical
          ? 'Critical'
          : record.operational_condition,
      }))

    const actions = currentData.actions
      .filter((record) => {
        if (record.status !== 'open') return false

        const overdue =
          record.due_date &&
          record.due_date < today

        return record.is_critical || overdue
      })
      .map((record) => {
        const overdue =
          record.due_date &&
          record.due_date < today

        return {
          id: record.id,
          title: record.title,
          meta: [
            record.owner_name
              ? `PIC: ${record.owner_name}`
              : '',
            record.due_date
              ? `Due: ${record.due_date}`
              : '',
          ]
            .filter(Boolean)
            .join(' | '),
          badge: overdue
            ? 'Overdue'
            : 'Critical',
        }
      })

    const safety = currentData.safety
      .filter((record) => {
        if (record.status !== 'open') return false

        return ['critical', 'high'].includes(
          normalize(record.severity),
        )
      })
      .map((record) => ({
        id: record.id,
        title: record.title,
        meta: [
          record.operational_area,
          record.reporter_name,
        ]
          .filter(Boolean)
          .join(' | '),
        badge: record.severity,
      }))

    const equipment = currentData.equipment
      .filter((record) => {
        if (record.workflow_status !== 'active') {
          return false
        }

        return (
          record.is_critical ||
          ['down', 'restricted', 'attention'].includes(
            normalize(record.condition),
          )
        )
      })
      .map((record) => ({
        id: record.id,
        title: record.equipment_name,
        meta: [
          record.asset_code,
          record.operational_area,
          record.operator_pic,
        ]
          .filter(Boolean)
          .join(' | '),
        badge: record.is_critical
          ? 'Critical'
          : record.condition,
      }))

    return {
      handovers,
      actions,
      safety,
      equipment,
    }
  }, [currentData])

  const recentActivity = useMemo(() => {
    const combined = [
      ...currentData.handovers.map((record) => ({
        id: `handover-${record.id}`,
        module: 'Handover',
        title: record.title,
        detail: [
          record.status,
          record.shift_label,
          record.operational_area,
        ]
          .filter(Boolean)
          .join(' | '),
        timestamp:
          record.updated_at ||
          record.created_at,
        to: '/app/handovers',
      })),

      ...currentData.actions.map((record) => ({
        id: `action-${record.id}`,
        module: 'Action',
        title: record.title,
        detail: [
          record.status,
          record.priority,
          record.owner_name,
        ]
          .filter(Boolean)
          .join(' | '),
        timestamp:
          record.updated_at ||
          record.created_at,
        to: '/app/actions',
      })),

      ...currentData.safety.map((record) => ({
        id: `safety-${record.id}`,
        module: 'Safety & Site',
        title: record.title,
        detail: [
          record.status,
          record.severity,
          record.operational_area,
        ]
          .filter(Boolean)
          .join(' | '),
        timestamp:
          record.updated_at ||
          record.created_at,
        to: '/app/safety',
      })),

      ...currentData.equipment.map((record) => ({
        id: `equipment-${record.id}`,
        module: 'Equipment',
        title: record.equipment_name,
        detail: [
          record.workflow_status,
          record.condition,
          record.asset_code,
        ]
          .filter(Boolean)
          .join(' | '),
        timestamp:
          record.updated_at ||
          record.created_at,
        to: '/app/equipment',
      })),
    ]

    return combined
      .sort(
        (a, b) =>
          new Date(b.timestamp || 0).getTime() -
          new Date(a.timestamp || 0).getTime(),
      )
      .slice(0, 8)
  }, [currentData])

  const equipmentAttention =
    metrics.downEquipment +
    metrics.restrictedEquipment

  return (
    <section className="module-page overview-page">
      <div className="module-heading">
        <div>
          <p className="eyebrow">
            OPERATIONS OVERVIEW
          </p>

          <h1>Operational command center</h1>

          <p className="intro">
            Current workspace status across shift handovers,
            outstanding actions, Safety & Site conditions,
            equipment availability, and operational priorities.
          </p>
        </div>

        <span className="module-status-badge success">
          Workspace command center
        </span>
      </div>

      <div className="overview-context-grid">
        <article>
          <span>Organization</span>
          <strong>
            {tenant.organization?.name ||
              'Not specified'}
          </strong>

        </article>

        <article>
          <span>Active workspace</span>
          <strong>
            {tenant.activeWorkspace?.name ||
              'Not selected'}
          </strong>

        </article>

        <article>
          <span>Access role</span>
          <strong>
            {tenant.membership?.role
              ? tenant.membership.role.charAt(0).toUpperCase() +
                tenant.membership.role.slice(1)
              : 'Member'}
          </strong>

        </article>
      </div>

      <section className="overview-section">
        <div className="overview-section-heading">
          <div>
            <p className="eyebrow">
              CURRENT STATUS
            </p>
            <h2>Operational Snapshot</h2>
          </div>

          <button
            type="button"
            className="secondary-button"
            disabled={loading}
            onClick={load}
          >
            {loading
              ? 'Refreshing...'
              : 'Refresh overview'}
          </button>
        </div>

        {loadError && (
          <div className="alert error">
            {loadError}
          </div>
        )}

        <div className="overview-command-metrics">
          <article>
            <span>Open handovers</span>
            <strong>{metrics.openHandovers}</strong>
          </article>

          <article>
            <span>Critical handovers</span>
            <strong>
              {metrics.criticalHandovers}
            </strong>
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
            <span>Equipment Attention</span>
            <strong>{equipmentAttention}</strong>
          </article>
        </div>
      </section>

      <section className="overview-section">
        <div className="overview-section-heading">
          <div>
            <p className="eyebrow">
              REQUIRES ATTENTION
            </p>
            <h2>Current Operational Priorities</h2>
          </div>

          <span>
            Active records only
          </span>
        </div>

        <div className="overview-command-grid">
          <AttentionCard
            eyebrow="HANDOVERS"
            title="Shift Handover Attention"
            count={attention.handovers.length}
            items={attention.handovers}
            emptyText="No critical, restricted, or stopped open handovers."
            link="/app/handovers"
            linkLabel="Open Handovers"
          />

          <AttentionCard
            eyebrow="ACTIONS"
            title="Outstanding Work Attention"
            count={attention.actions.length}
            items={attention.actions}
            emptyText="No overdue or critical open actions."
            link="/app/actions"
            linkLabel="Open Actions"
          />

          <AttentionCard
            eyebrow="SAFETY & SITE"
            title="Safety Attention"
            count={attention.safety.length}
            items={attention.safety}
            emptyText="No open high or critical Safety & Site records."
            link="/app/safety"
            linkLabel="Open Safety & Site"
          />

          <AttentionCard
            eyebrow="EQUIPMENT"
            title="Equipment Attention"
            count={attention.equipment.length}
            items={attention.equipment}
            emptyText="No active equipment requires attention."
            link="/app/equipment"
            linkLabel="Open Equipment"
          />
        </div>
      </section>

      <section className="overview-section">
        <div className="overview-section-heading">
          <div>
            <p className="eyebrow">
              QUICK ACTIONS
            </p>
            <h2>Continue Operational Work</h2>
          </div>
        </div>

        <div className="overview-quick-actions">
          <Link
            to="/app/handovers"
            className="overview-quick-action"
          >
            <strong>Record handover</strong>
            <span>
              Create or continue shift handover records.
            </span>
          </Link>

          <Link
            to="/app/actions"
            className="overview-quick-action"
          >
            <strong>Track actions</strong>
            <span>
              Manage source-linked outstanding work.
            </span>
          </Link>

          <Link
            to="/app/safety"
            className="overview-quick-action"
          >
            <strong>Log Safety & Site</strong>
            <span>
              Record observations and photo evidence.
            </span>
          </Link>

          <Link
            to="/app/equipment"
            className="overview-quick-action"
          >
            <strong>Update equipment</strong>
            <span>
              Record current operational condition.
            </span>
          </Link>

          <Link
            to="/app/reports"
            className="overview-quick-action"
          >
            <strong>Run report</strong>
            <span>
              Filter history and export Excel.
            </span>
          </Link>
        </div>
      </section>

      <section className="overview-section">
        <div className="overview-section-heading">
          <div>
            <p className="eyebrow">
              RECENT ACTIVITY
            </p>
            <h2>Latest Workspace Updates</h2>
          </div>

          <span>
            Up to 8 latest records
          </span>
        </div>

        {loading ? (
          <div className="overview-empty-state large">
            Loading current workspace activity...
          </div>
        ) : recentActivity.length === 0 ? (
          <div className="overview-empty-state large">
            No operational activity is available yet.
          </div>
        ) : (
          <div className="overview-recent-list">
            {recentActivity.map((item) => (
              <Link
                to={item.to}
                className="overview-recent-item"
                key={item.id}
              >
                <span className="overview-recent-module">
                  {item.module}
                </span>

                <div>
                  <strong>{item.title}</strong>
                  <span>{item.detail}</span>
                </div>

                <time>
                  {formatDateTime(item.timestamp)}
                </time>
              </Link>
            ))}
          </div>
        )}
      </section>

      <div className="security-note dark-note">
        <strong>
          Overview reflects the active workspace only.
        </strong>

        <span>
          Current attention metrics exclude archived history.
          Data remains protected by authenticated Supabase RLS;
          this page introduces no additional database permissions.
        </span>
      </div>
    </section>
  )
}