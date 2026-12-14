import { supabase } from '../../lib/supabase/client'

const PAGE_SIZE = 1000

const handoverColumns = [
  'id',
  'workspace_id',
  'handover_date',
  'shift_label',
  'title',
  'summary',
  'operational_area',
  'shift_pic',
  'operational_condition',
  'next_shift_focus',
  'status',
  'is_critical',
  'created_by',
  'updated_by',
  'completed_by',
  'created_at',
  'updated_at',
  'completed_at',
  'archived_at',
].join(',')

const actionColumns = [
  'id',
  'workspace_id',
  'handover_id',
  'title',
  'details',
  'owner_name',
  'priority',
  'due_date',
  'status',
  'is_critical',
  'target_shift_label',
  'target_shift_date',
  'carry_forward_reason',
  'carry_forward_count',
  'last_carried_forward_at',
  'last_carried_forward_by',
  'acknowledgement_status',
  'acknowledgement_note',
  'acknowledged_at',
  'acknowledged_by',
  'created_by',
  'updated_by',
  'completed_by',
  'created_at',
  'updated_at',
  'completed_at',
  'archived_at',
].join(',')

const actionEventColumns = [
  'id',
  'workspace_id',
  'action_id',
  'event_type',
  'from_shift_label',
  'from_shift_date',
  'to_shift_label',
  'to_shift_date',
  'reason',
  'note',
  'owner_name',
  'created_by',
  'created_at',
].join(',')

const safetyColumns = [
  'id',
  'workspace_id',
  'observation_date',
  'record_type',
  'title',
  'description',
  'operational_area',
  'reporter_name',
  'severity',
  'status',
  'created_by',
  'updated_by',
  'resolved_by',
  'archived_by',
  'created_at',
  'updated_at',
  'resolved_at',
  'archived_at',
].join(',')

const photoColumns = [
  'id',
  'workspace_id',
  'safety_site_record_id',
  'object_path',
  'original_name',
  'mime_type',
  'file_size',
  'caption',
  'created_by',
  'updated_by',
  'archived_by',
  'created_at',
  'updated_at',
  'archived_at',
].join(',')

const equipmentColumns = [
  'id',
  'workspace_id',
  'observed_at',
  'equipment_name',
  'asset_code',
  'equipment_type',
  'operational_area',
  'operator_pic',
  'condition',
  'workflow_status',
  'notes',
  'is_critical',
  'created_by',
  'updated_by',
  'restored_by',
  'archived_by',
  'created_at',
  'updated_at',
  'restored_at',
  'archived_at',
].join(',')

export const defaultReportFilters = {
  search: '',
  from: '',
  to: '',
  critical: 'all',
  includeArchived: false,

  handoverStatus: 'all',
  handoverShift: 'all',
  handoverCondition: 'all',

  actionStatus: 'all',
  actionPriority: 'all',

  safetyStatus: 'all',
  safetySeverity: 'all',
  safetyType: 'all',

  equipmentWorkflow: 'all',
  equipmentCondition: 'all',
}

function requireClient() {
  if (!supabase) {
    throw new Error('Supabase environment is not configured.')
  }

  return supabase
}

async function fetchAllWorkspaceRows({
  table,
  columns,
  workspaceId,
  orderBy,
}) {
  const client = requireClient()

  const rows = []
  let offset = 0

  while (true) {
    let query = client
      .from(table)
      .select(columns)
      .eq('workspace_id', workspaceId)

    for (const order of orderBy) {
      query = query.order(order.column, {
        ascending: order.ascending ?? false,
        nullsFirst: order.nullsFirst,
      })
    }

    const { data, error } = await query.range(
      offset,
      offset + PAGE_SIZE - 1,
    )

    if (error) {
      throw new Error(`${table}: ${error.message}`)
    }

    const page = data ?? []
    rows.push(...page)

    if (page.length < PAGE_SIZE) {
      break
    }

    offset += PAGE_SIZE
  }

  return rows
}

export async function loadReportData(workspaceId) {
  const [
    handovers,
    actions,
    actionEvents,
    safety,
    photos,
    equipment,
  ] = await Promise.all([
    fetchAllWorkspaceRows({
      table: 'handovers',
      columns: handoverColumns,
      workspaceId,
      orderBy: [
        { column: 'handover_date', ascending: false },
        { column: 'created_at', ascending: false },
      ],
    }),

    fetchAllWorkspaceRows({
      table: 'handover_actions',
      columns: actionColumns,
      workspaceId,
      orderBy: [
        { column: 'created_at', ascending: false },
      ],
    }),

    fetchAllWorkspaceRows({
      table: 'handover_action_events',
      columns: actionEventColumns,
      workspaceId,
      orderBy: [
        { column: 'created_at', ascending: false },
      ],
    }),

    fetchAllWorkspaceRows({
      table: 'safety_site_records',
      columns: safetyColumns,
      workspaceId,
      orderBy: [
        { column: 'observation_date', ascending: false },
        { column: 'created_at', ascending: false },
      ],
    }),

    fetchAllWorkspaceRows({
      table: 'safety_site_photos',
      columns: photoColumns,
      workspaceId,
      orderBy: [
        { column: 'created_at', ascending: false },
      ],
    }),

    fetchAllWorkspaceRows({
      table: 'equipment_status_records',
      columns: equipmentColumns,
      workspaceId,
      orderBy: [
        { column: 'observed_at', ascending: false },
        { column: 'created_at', ascending: false },
      ],
    }),
  ])

  return {
    handovers,
    actions,
    actionEvents,
    safety,
    photos,
    equipment,
  }
}

function normalize(value) {
  return String(value ?? '').trim().toLowerCase()
}

function dateOnly(value) {
  if (!value) return ''

  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return value
  }

  const parsed = new Date(value)

  if (Number.isNaN(parsed.getTime())) {
    return ''
  }

  const offset = parsed.getTimezoneOffset() * 60_000

  return new Date(parsed.getTime() - offset)
    .toISOString()
    .slice(0, 10)
}

function inPeriod(value, from, to) {
  const candidate = dateOnly(value)

  if (!candidate) return true
  if (from && candidate < from) return false
  if (to && candidate > to) return false

  return true
}

function archiveAllowed(row, filters) {
  return filters.includeArchived || !row.archived_at
}

function criticalAllowed(row, filters) {
  if (filters.critical === 'critical') {
    return Boolean(row.is_critical)
  }

  if (filters.critical === 'standard') {
    return !row.is_critical
  }

  return true
}

function searchAllowed(values, search) {
  const needle = normalize(search)

  if (!needle) return true

  return normalize(values.join(' ')).includes(needle)
}

export function filterReportData(raw, filters) {
  const sourceHandoverMap = new Map(
    raw.handovers.map((handover) => [
      handover.id,
      handover,
    ]),
  )

  const safetySourceMap = new Map(
    raw.safety.map((record) => [
      record.id,
      record,
    ]),
  )

  const handovers = raw.handovers.filter((record) => {
    if (!archiveAllowed(record, filters)) return false
    if (!criticalAllowed(record, filters)) return false

    if (
      filters.handoverStatus !== 'all' &&
      record.status !== filters.handoverStatus
    ) {
      return false
    }

    if (
      filters.handoverShift !== 'all' &&
      record.shift_label !== filters.handoverShift
    ) {
      return false
    }

    if (
      filters.handoverCondition !== 'all' &&
      record.operational_condition !== filters.handoverCondition
    ) {
      return false
    }

    if (
      !inPeriod(
        record.handover_date,
        filters.from,
        filters.to,
      )
    ) {
      return false
    }

    return searchAllowed(
      [
        record.title,
        record.summary,
        record.operational_area,
        record.shift_pic,
        record.shift_label,
        record.operational_condition,
        record.next_shift_focus,
        record.status,
      ],
      filters.search,
    )
  })

  const actions = raw.actions
    .filter((record) => {
      if (!archiveAllowed(record, filters)) return false
      if (!criticalAllowed(record, filters)) return false

      if (
        filters.actionStatus !== 'all' &&
        record.status !== filters.actionStatus
      ) {
        return false
      }

      if (
        filters.actionPriority !== 'all' &&
        record.priority !== filters.actionPriority
      ) {
        return false
      }

      if (
        !inPeriod(
          record.created_at,
          filters.from,
          filters.to,
        )
      ) {
        return false
      }

      const source = sourceHandoverMap.get(record.handover_id)

      return searchAllowed(
        [
          record.title,
          record.details,
          record.owner_name,
          record.priority,
          record.status,
          record.due_date,
          record.target_shift_label,
          record.target_shift_date,
          record.carry_forward_reason,
          record.acknowledgement_status,
          source?.title,
          source?.operational_area,
          source?.shift_label,
        ],
        filters.search,
      )
    })
    .map((record) => {
      const source = sourceHandoverMap.get(record.handover_id)

      return {
        ...record,
        source_handover_title: source?.title ?? '',
        source_handover_date: source?.handover_date ?? '',
        source_handover_shift: source?.shift_label ?? '',
        source_handover_area: source?.operational_area ?? '',
      }
    })

  const filteredActionIds = new Set(
    actions.map((record) => record.id),
  )
  const actionMap = new Map(
    actions.map((record) => [record.id, record]),
  )
  const actionEvents = (raw.actionEvents ?? [])
    .filter(
      (event) =>
        filteredActionIds.has(event.action_id) &&
        inPeriod(event.created_at, filters.from, filters.to),
    )
    .map((event) => ({
      ...event,
      action_title: actionMap.get(event.action_id)?.title ?? '',
    }))

  const safety = raw.safety.filter((record) => {
    if (!archiveAllowed(record, filters)) return false

    if (
      filters.safetyStatus !== 'all' &&
      record.status !== filters.safetyStatus
    ) {
      return false
    }

    if (
      filters.safetySeverity !== 'all' &&
      record.severity !== filters.safetySeverity
    ) {
      return false
    }

    if (
      filters.safetyType !== 'all' &&
      record.record_type !== filters.safetyType
    ) {
      return false
    }

    if (
      filters.critical === 'critical' &&
      record.severity !== 'critical'
    ) {
      return false
    }

    if (
      filters.critical === 'standard' &&
      record.severity === 'critical'
    ) {
      return false
    }

    if (
      !inPeriod(
        record.observation_date,
        filters.from,
        filters.to,
      )
    ) {
      return false
    }

    return searchAllowed(
      [
        record.title,
        record.description,
        record.operational_area,
        record.reporter_name,
        record.severity,
        record.status,
        record.record_type,
      ],
      filters.search,
    )
  })

  const equipment = raw.equipment.filter((record) => {
    if (!archiveAllowed(record, filters)) return false
    if (!criticalAllowed(record, filters)) return false

    if (
      filters.equipmentWorkflow !== 'all' &&
      record.workflow_status !== filters.equipmentWorkflow
    ) {
      return false
    }

    if (
      filters.equipmentCondition !== 'all' &&
      record.condition !== filters.equipmentCondition
    ) {
      return false
    }

    if (
      !inPeriod(
        record.observed_at,
        filters.from,
        filters.to,
      )
    ) {
      return false
    }

    return searchAllowed(
      [
        record.equipment_name,
        record.asset_code,
        record.equipment_type,
        record.operational_area,
        record.operator_pic,
        record.condition,
        record.workflow_status,
        record.notes,
      ],
      filters.search,
    )
  })

  const filteredSafetyIds = new Set(
    safety.map((record) => record.id),
  )

  const photos = raw.photos
    .filter((photo) => {
      if (!archiveAllowed(photo, filters)) return false

      return filteredSafetyIds.has(
        photo.safety_site_record_id,
      )
    })
    .map((photo) => {
      const source = safetySourceMap.get(
        photo.safety_site_record_id,
      )

      return {
        ...photo,
        source_safety_title: source?.title ?? '',
        source_safety_date: source?.observation_date ?? '',
        source_safety_type: source?.record_type ?? '',
        source_safety_severity: source?.severity ?? '',
      }
    })

  return {
    handovers,
    actions,
    actionEvents,
    safety,
    photos,
    equipment,
  }
}

export function getReportMetrics(data) {
  const today = dateOnly(new Date().toISOString())

  const openHandovers = data.handovers.filter(
    (record) =>
      record.status === 'open' &&
      !record.archived_at,
  )

  const openActions = data.actions.filter(
    (record) =>
      record.status === 'open' &&
      !record.archived_at,
  )

  const openSafety = data.safety.filter(
    (record) =>
      record.status === 'open' &&
      !record.archived_at,
  )

  const activeEquipment = data.equipment.filter(
    (record) =>
      record.workflow_status === 'active' &&
      !record.archived_at,
  )

  const overdueActions = openActions.filter(
    (record) =>
      record.due_date &&
      dateOnly(record.due_date) < today,
  )

  return {
    totalOperational:
      data.handovers.length +
      data.actions.length +
      data.safety.length +
      data.equipment.length,

    handovers: data.handovers.length,
    openHandovers: openHandovers.length,
    criticalHandovers: openHandovers.filter(
      (record) => record.is_critical,
    ).length,

    actions: data.actions.length,
    openActions: openActions.length,
    overdueActions: overdueActions.length,
    criticalActions: openActions.filter(
      (record) => record.is_critical,
    ).length,

    safety: data.safety.length,
    openSafety: openSafety.length,
    criticalSafety: openSafety.filter(
      (record) => record.severity === 'critical',
    ).length,

    equipment: data.equipment.length,
    activeEquipment: activeEquipment.length,
    downEquipment: activeEquipment.filter(
      (record) => record.condition === 'down',
    ).length,
    restrictedEquipment: activeEquipment.filter(
      (record) => record.condition === 'restricted',
    ).length,
    criticalEquipment: activeEquipment.filter(
      (record) => record.is_critical,
    ).length,

    photos: data.photos.length,
  }
}
