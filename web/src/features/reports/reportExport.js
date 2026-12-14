import { getReportMetrics } from './reportService'

function humanize(value) {
  if (!value) return ''

  return String(value)
    .replaceAll('_', ' ')
    .replace(/\b\w/g, (character) =>
      character.toUpperCase(),
    )
}

function yesNo(value) {
  return value ? 'Yes' : 'No'
}

function activeArchiveLabel(record) {
  return record.archived_at ? 'Archived' : 'Active'
}

function formatDate(value) {
  if (!value) return ''

  const date = new Date(
    /^\d{4}-\d{2}-\d{2}$/.test(value)
      ? `${value}T00:00:00`
      : value,
  )

  if (Number.isNaN(date.getTime())) {
    return value
  }

  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  }).format(date)
}

function formatDateTime(value) {
  if (!value) return ''

  const date = new Date(value)

  if (Number.isNaN(date.getTime())) {
    return value
  }

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}

function sanitizeFilename(value) {
  return String(value || 'Workspace')
    .replace(/[<>:"/\\|?*]+/g, '-')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 80)
}

function timestampForFilename() {
  const now = new Date()
  const offset = now.getTimezoneOffset() * 60_000

  return new Date(now.getTime() - offset)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace('T', '_')
    .slice(0, 13)
}

function columnLetter(number) {
  let value = number
  let output = ''

  while (value > 0) {
    const remainder = (value - 1) % 26
    output =
      String.fromCharCode(65 + remainder) +
      output

    value = Math.floor((value - 1) / 26)
  }

  return output
}

function styleHeader(row) {
  row.height = 24

  row.eachCell((cell) => {
    cell.font = {
      bold: true,
      color: { argb: 'FFFFFFFF' },
    }

    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF10203B' },
    }

    cell.alignment = {
      vertical: 'middle',
      horizontal: 'left',
      wrapText: true,
    }

    cell.border = {
      bottom: {
        style: 'thin',
        color: { argb: 'FFCBD5E1' },
      },
    }
  })
}

function styleDataWorksheet(worksheet, columns) {
  worksheet.columns = columns

  styleHeader(worksheet.getRow(1))

  worksheet.views = [
    {
      state: 'frozen',
      ySplit: 1,
    },
  ]

  worksheet.autoFilter =
    `A1:${columnLetter(columns.length)}1`

  worksheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return

    row.alignment = {
      vertical: 'top',
      wrapText: true,
    }

    if (rowNumber % 2 === 0) {
      row.eachCell((cell) => {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFF8FAFC' },
        }
      })
    }
  })
}

function addSummarySheet({
  workbook,
  data,
  filters,
  organizationName,
  workspaceName,
  workspaceCode,
}) {
  const metrics = getReportMetrics(data)
  const worksheet = workbook.addWorksheet('Summary')

  worksheet.views = [
    {
      state: 'frozen',
      ySplit: 2,
    },
  ]

  worksheet.mergeCells('A1:D1')

  const titleCell = worksheet.getCell('A1')
  titleCell.value = 'ShiftBridge Operational Report'
  titleCell.font = {
    bold: true,
    size: 18,
    color: { argb: 'FFFFFFFF' },
  }

  titleCell.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF10203B' },
  }

  titleCell.alignment = {
    vertical: 'middle',
  }

  worksheet.getRow(1).height = 32

  const contextRows = [
    ['Organization', organizationName || 'Not specified'],
    [
      'Workspace',
      workspaceCode
        ? `${workspaceName} (${workspaceCode})`
        : workspaceName,
    ],
    ['Generated At', formatDateTime(new Date().toISOString())],
    [
      'Reporting Period',
      filters.from || filters.to
        ? `${filters.from || 'Start'} to ${filters.to || 'Latest'}`
        : 'All dates',
    ],
    [
      'Archive Scope',
      filters.includeArchived
        ? 'Active + archived history'
        : 'Active records only',
    ],
    [
      'Critical Filter',
      humanize(filters.critical),
    ],
    [
      'Search',
      filters.search || 'No search filter',
    ],
  ]

  let rowIndex = 3

  for (const [label, value] of contextRows) {
    worksheet.getCell(rowIndex, 1).value = label
    worksheet.getCell(rowIndex, 1).font = { bold: true }

    worksheet.getCell(rowIndex, 2).value = value

    rowIndex += 1
  }

  rowIndex += 1

  worksheet.mergeCells(
    rowIndex,
    1,
    rowIndex,
    4,
  )

  const metricHeading = worksheet.getCell(rowIndex, 1)
  metricHeading.value = 'Filtered Operational Summary'
  metricHeading.font = {
    bold: true,
    color: { argb: 'FFFFFFFF' },
  }

  metricHeading.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF334155' },
  }

  rowIndex += 1

  const metricRows = [
    ['Total Operational Records', metrics.totalOperational],
    ['Handovers', metrics.handovers],
    ['Open Handovers', metrics.openHandovers],
    ['Critical Open Handovers', metrics.criticalHandovers],
    ['Outstanding Actions', metrics.actions],
    ['Open Actions', metrics.openActions],
    ['Overdue Open Actions', metrics.overdueActions],
    ['Critical Open Actions', metrics.criticalActions],
    ['Safety & Site Records', metrics.safety],
    ['Open Safety & Site', metrics.openSafety],
    ['Critical Open Safety & Site', metrics.criticalSafety],
    ['Equipment Records', metrics.equipment],
    ['Active Equipment Statuses', metrics.activeEquipment],
    ['Down Active Equipment', metrics.downEquipment],
    ['Restricted Active Equipment', metrics.restrictedEquipment],
    ['Critical Active Equipment', metrics.criticalEquipment],
    ['Photo References', metrics.photos],
  ]

  for (const [label, value] of metricRows) {
    worksheet.getCell(rowIndex, 1).value = label
    worksheet.getCell(rowIndex, 2).value = value

    worksheet.getCell(rowIndex, 1).font = {
      bold: true,
    }

    rowIndex += 1
  }

  rowIndex += 1

  worksheet.mergeCells(
    rowIndex,
    1,
    rowIndex,
    4,
  )

  const sheetHeading = worksheet.getCell(rowIndex, 1)
  sheetHeading.value = 'Workbook Sheets'
  sheetHeading.font = {
    bold: true,
    color: { argb: 'FFFFFFFF' },
  }

  sheetHeading.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF334155' },
  }

  rowIndex += 1

  const sheets = [
    ['Handovers', data.handovers.length],
    ['Outstanding Actions', data.actions.length],
    ['Safety & Site', data.safety.length],
    ['Equipment', data.equipment.length],
    ['Photo References', data.photos.length],
  ]

  for (const [name, count] of sheets) {
    worksheet.getCell(rowIndex, 1).value = name
    worksheet.getCell(rowIndex, 2).value = count
    rowIndex += 1
  }

  worksheet.getColumn(1).width = 32
  worksheet.getColumn(2).width = 42
  worksheet.getColumn(3).width = 20
  worksheet.getColumn(4).width = 20
}

function addHandoversSheet(workbook, rows) {
  const worksheet = workbook.addWorksheet('Handovers')

  const columns = [
    { header: 'Handover Date', key: 'handoverDate', width: 16 },
    { header: 'Shift', key: 'shift', width: 16 },
    { header: 'Title', key: 'title', width: 30 },
    { header: 'Operational Area', key: 'area', width: 22 },
    { header: 'Shift PIC', key: 'pic', width: 20 },
    { header: 'Condition', key: 'condition', width: 18 },
    { header: 'Status', key: 'status', width: 14 },
    { header: 'Critical', key: 'critical', width: 12 },
    { header: 'Summary / Notes', key: 'summary', width: 38 },
    { header: 'Next Shift Focus', key: 'focus', width: 38 },
    { header: 'Record Scope', key: 'scope', width: 14 },
    { header: 'Completed At', key: 'completedAt', width: 22 },
    { header: 'Created At', key: 'createdAt', width: 22 },
    { header: 'Updated At', key: 'updatedAt', width: 22 },
    { header: 'Archived At', key: 'archivedAt', width: 22 },
    { header: 'Record ID', key: 'id', width: 38 },
    { header: 'Created By User ID', key: 'createdBy', width: 38 },
    { header: 'Updated By User ID', key: 'updatedBy', width: 38 },
    { header: 'Completed By User ID', key: 'completedBy', width: 38 },
  ]

  styleDataWorksheet(worksheet, columns)

  worksheet.addRows(
    rows.map((record) => ({
      handoverDate: formatDate(record.handover_date),
      shift: record.shift_label || '',
      title: record.title || '',
      area: record.operational_area || '',
      pic: record.shift_pic || '',
      condition: humanize(record.operational_condition),
      status: humanize(record.status),
      critical: yesNo(record.is_critical),
      summary: record.summary || '',
      focus: record.next_shift_focus || '',
      scope: activeArchiveLabel(record),
      completedAt: formatDateTime(record.completed_at),
      createdAt: formatDateTime(record.created_at),
      updatedAt: formatDateTime(record.updated_at),
      archivedAt: formatDateTime(record.archived_at),
      id: record.id,
      createdBy: record.created_by || '',
      updatedBy: record.updated_by || '',
      completedBy: record.completed_by || '',
    })),
  )
}

function addActionsSheet(workbook, rows) {
  const worksheet = workbook.addWorksheet('Outstanding Actions')

  const columns = [
    { header: 'Action Title', key: 'title', width: 32 },
    { header: 'Source Handover', key: 'source', width: 30 },
    { header: 'Source Handover Date', key: 'sourceDate', width: 18 },
    { header: 'Source Shift', key: 'sourceShift', width: 16 },
    { header: 'Source Area', key: 'sourceArea', width: 22 },
    { header: 'Target Shift', key: 'targetShift', width: 18 },
    { header: 'Target Shift Date', key: 'targetShiftDate', width: 18 },
    { header: 'Carry-forward Count', key: 'carryCount', width: 18 },
    { header: 'Carry-forward Reason', key: 'carryReason', width: 38 },
    { header: 'Acknowledgement', key: 'acknowledgement', width: 20 },
    { header: 'Acknowledgement Note', key: 'acknowledgementNote', width: 34 },
    { header: 'Acknowledged At', key: 'acknowledgedAt', width: 22 },
    { header: 'Last Carried At', key: 'lastCarriedAt', width: 22 },
    { header: 'Owner / PIC', key: 'owner', width: 20 },
    { header: 'Priority', key: 'priority', width: 14 },
    { header: 'Due Date', key: 'dueDate', width: 16 },
    { header: 'Status', key: 'status', width: 14 },
    { header: 'Critical', key: 'critical', width: 12 },
    { header: 'Details / Required Result', key: 'details', width: 42 },
    { header: 'Record Scope', key: 'scope', width: 14 },
    { header: 'Completed At', key: 'completedAt', width: 22 },
    { header: 'Created At', key: 'createdAt', width: 22 },
    { header: 'Updated At', key: 'updatedAt', width: 22 },
    { header: 'Archived At', key: 'archivedAt', width: 22 },
    { header: 'Action ID', key: 'id', width: 38 },
    { header: 'Source Handover ID', key: 'handoverId', width: 38 },
    { header: 'Created By User ID', key: 'createdBy', width: 38 },
    { header: 'Updated By User ID', key: 'updatedBy', width: 38 },
    { header: 'Completed By User ID', key: 'completedBy', width: 38 },
    { header: 'Acknowledged By User ID', key: 'acknowledgedBy', width: 38 },
    { header: 'Last Carried By User ID', key: 'lastCarriedBy', width: 38 },
  ]

  styleDataWorksheet(worksheet, columns)

  worksheet.addRows(
    rows.map((record) => ({
      title: record.title || '',
      source: record.source_handover_title || '',
      sourceDate: formatDate(record.source_handover_date),
      sourceShift: record.source_handover_shift || '',
      sourceArea: record.source_handover_area || '',
      targetShift: record.target_shift_label || '',
      targetShiftDate: formatDate(record.target_shift_date),
      carryCount: record.carry_forward_count ?? 0,
      carryReason: record.carry_forward_reason || '',
      acknowledgement: humanize(record.acknowledgement_status),
      acknowledgementNote: record.acknowledgement_note || '',
      acknowledgedAt: formatDateTime(record.acknowledged_at),
      lastCarriedAt: formatDateTime(record.last_carried_forward_at),
      owner: record.owner_name || '',
      priority: humanize(record.priority),
      dueDate: formatDate(record.due_date),
      status: humanize(record.status),
      critical: yesNo(record.is_critical),
      details: record.details || '',
      scope: activeArchiveLabel(record),
      completedAt: formatDateTime(record.completed_at),
      createdAt: formatDateTime(record.created_at),
      updatedAt: formatDateTime(record.updated_at),
      archivedAt: formatDateTime(record.archived_at),
      id: record.id,
      handoverId: record.handover_id,
      createdBy: record.created_by || '',
      updatedBy: record.updated_by || '',
      completedBy: record.completed_by || '',
      acknowledgedBy: record.acknowledged_by || '',
      lastCarriedBy: record.last_carried_forward_by || '',
    })),
  )
}

function addActionWorkflowSheet(workbook, rows) {
  const worksheet = workbook.addWorksheet('Action Workflow')

  const columns = [
    { header: 'Event Date & Time', key: 'eventAt', width: 22 },
    { header: 'Event Type', key: 'eventType', width: 18 },
    { header: 'Action Title', key: 'actionTitle', width: 32 },
    { header: 'From Shift', key: 'fromShift', width: 18 },
    { header: 'From Shift Date', key: 'fromDate', width: 18 },
    { header: 'To Shift', key: 'toShift', width: 18 },
    { header: 'To Shift Date', key: 'toDate', width: 18 },
    { header: 'Owner / PIC', key: 'owner', width: 22 },
    { header: 'Carry-forward Reason', key: 'reason', width: 38 },
    { header: 'Workflow Note', key: 'note', width: 34 },
    { header: 'Action ID', key: 'actionId', width: 38 },
    { header: 'Event ID', key: 'eventId', width: 38 },
    { header: 'Actor User ID', key: 'createdBy', width: 38 },
  ]

  styleDataWorksheet(worksheet, columns)

  worksheet.addRows(
    rows.map((event) => ({
      eventAt: formatDateTime(event.created_at),
      eventType: humanize(event.event_type),
      actionTitle: event.action_title || '',
      fromShift: event.from_shift_label || '',
      fromDate: formatDate(event.from_shift_date),
      toShift: event.to_shift_label || '',
      toDate: formatDate(event.to_shift_date),
      owner: event.owner_name || '',
      reason: event.reason || '',
      note: event.note || '',
      actionId: event.action_id,
      eventId: event.id,
      createdBy: event.created_by || '',
    })),
  )
}

function addSafetySheet(workbook, rows, photos) {
  const worksheet = workbook.addWorksheet('Safety & Site')

  const photoCount = new Map()

  for (const photo of photos) {
    photoCount.set(
      photo.safety_site_record_id,
      (photoCount.get(photo.safety_site_record_id) ?? 0) + 1,
    )
  }

  const columns = [
    { header: 'Observation Date', key: 'date', width: 18 },
    { header: 'Record Type', key: 'type', width: 20 },
    { header: 'Title', key: 'title', width: 32 },
    { header: 'Operational Area', key: 'area', width: 24 },
    { header: 'Reporter / PIC', key: 'reporter', width: 20 },
    { header: 'Severity', key: 'severity', width: 14 },
    { header: 'Status', key: 'status', width: 14 },
    { header: 'Description / Observation', key: 'description', width: 44 },
    { header: 'Photo References', key: 'photos', width: 16 },
    { header: 'Record Scope', key: 'scope', width: 14 },
    { header: 'Resolved At', key: 'resolvedAt', width: 22 },
    { header: 'Created At', key: 'createdAt', width: 22 },
    { header: 'Updated At', key: 'updatedAt', width: 22 },
    { header: 'Archived At', key: 'archivedAt', width: 22 },
    { header: 'Record ID', key: 'id', width: 38 },
    { header: 'Created By User ID', key: 'createdBy', width: 38 },
    { header: 'Updated By User ID', key: 'updatedBy', width: 38 },
    { header: 'Resolved By User ID', key: 'resolvedBy', width: 38 },
    { header: 'Archived By User ID', key: 'archivedBy', width: 38 },
  ]

  styleDataWorksheet(worksheet, columns)

  worksheet.addRows(
    rows.map((record) => ({
      date: formatDate(record.observation_date),
      type: humanize(record.record_type),
      title: record.title || '',
      area: record.operational_area || '',
      reporter: record.reporter_name || '',
      severity: humanize(record.severity),
      status: humanize(record.status),
      description: record.description || '',
      photos: photoCount.get(record.id) ?? 0,
      scope: activeArchiveLabel(record),
      resolvedAt: formatDateTime(record.resolved_at),
      createdAt: formatDateTime(record.created_at),
      updatedAt: formatDateTime(record.updated_at),
      archivedAt: formatDateTime(record.archived_at),
      id: record.id,
      createdBy: record.created_by || '',
      updatedBy: record.updated_by || '',
      resolvedBy: record.resolved_by || '',
      archivedBy: record.archived_by || '',
    })),
  )
}

function addEquipmentSheet(workbook, rows) {
  const worksheet = workbook.addWorksheet('Equipment')

  const columns = [
    { header: 'Observed At', key: 'observedAt', width: 22 },
    { header: 'Equipment / Asset Name', key: 'name', width: 28 },
    { header: 'Asset / Unit Code', key: 'code', width: 18 },
    { header: 'Equipment Type', key: 'type', width: 20 },
    { header: 'Operational Area', key: 'area', width: 22 },
    { header: 'Operator / PIC', key: 'pic', width: 20 },
    { header: 'Condition', key: 'condition', width: 16 },
    { header: 'Workflow', key: 'workflow', width: 14 },
    { header: 'Critical', key: 'critical', width: 12 },
    { header: 'Operational Notes', key: 'notes', width: 44 },
    { header: 'Record Scope', key: 'scope', width: 14 },
    { header: 'Restored At', key: 'restoredAt', width: 22 },
    { header: 'Created At', key: 'createdAt', width: 22 },
    { header: 'Updated At', key: 'updatedAt', width: 22 },
    { header: 'Archived At', key: 'archivedAt', width: 22 },
    { header: 'Record ID', key: 'id', width: 38 },
    { header: 'Created By User ID', key: 'createdBy', width: 38 },
    { header: 'Updated By User ID', key: 'updatedBy', width: 38 },
    { header: 'Restored By User ID', key: 'restoredBy', width: 38 },
    { header: 'Archived By User ID', key: 'archivedBy', width: 38 },
  ]

  styleDataWorksheet(worksheet, columns)

  worksheet.addRows(
    rows.map((record) => ({
      observedAt: formatDateTime(record.observed_at),
      name: record.equipment_name || '',
      code: record.asset_code || '',
      type: record.equipment_type || '',
      area: record.operational_area || '',
      pic: record.operator_pic || '',
      condition: humanize(record.condition),
      workflow: humanize(record.workflow_status),
      critical: yesNo(record.is_critical),
      notes: record.notes || '',
      scope: activeArchiveLabel(record),
      restoredAt: formatDateTime(record.restored_at),
      createdAt: formatDateTime(record.created_at),
      updatedAt: formatDateTime(record.updated_at),
      archivedAt: formatDateTime(record.archived_at),
      id: record.id,
      createdBy: record.created_by || '',
      updatedBy: record.updated_by || '',
      restoredBy: record.restored_by || '',
      archivedBy: record.archived_by || '',
    })),
  )
}

function addPhotoSheet(workbook, rows) {
  const worksheet = workbook.addWorksheet('Photo References')

  const columns = [
    { header: 'Safety / Site Record', key: 'source', width: 32 },
    { header: 'Observation Date', key: 'sourceDate', width: 18 },
    { header: 'Record Type', key: 'sourceType', width: 20 },
    { header: 'Severity', key: 'severity', width: 14 },
    { header: 'Original Filename', key: 'filename', width: 30 },
    { header: 'MIME Type', key: 'mime', width: 18 },
    { header: 'File Size (MB)', key: 'size', width: 16 },
    { header: 'Caption', key: 'caption', width: 34 },
    { header: 'Photo Scope', key: 'scope', width: 14 },
    { header: 'Private Object Path', key: 'path', width: 60 },
    { header: 'Uploaded At', key: 'createdAt', width: 22 },
    { header: 'Updated At', key: 'updatedAt', width: 22 },
    { header: 'Archived At', key: 'archivedAt', width: 22 },
    { header: 'Photo ID', key: 'id', width: 38 },
    { header: 'Source Safety Record ID', key: 'sourceId', width: 38 },
    { header: 'Created By User ID', key: 'createdBy', width: 38 },
    { header: 'Updated By User ID', key: 'updatedBy', width: 38 },
    { header: 'Archived By User ID', key: 'archivedBy', width: 38 },
  ]

  styleDataWorksheet(worksheet, columns)

  worksheet.addRows(
    rows.map((photo) => ({
      source: photo.source_safety_title || '',
      sourceDate: formatDate(photo.source_safety_date),
      sourceType: humanize(photo.source_safety_type),
      severity: humanize(photo.source_safety_severity),
      filename: photo.original_name || '',
      mime: photo.mime_type || '',
      size: Number(
        (Number(photo.file_size || 0) / 1024 / 1024)
          .toFixed(3),
      ),
      caption: photo.caption || '',
      scope: activeArchiveLabel(photo),
      path: photo.object_path || '',
      createdAt: formatDateTime(photo.created_at),
      updatedAt: formatDateTime(photo.updated_at),
      archivedAt: formatDateTime(photo.archived_at),
      id: photo.id,
      sourceId: photo.safety_site_record_id,
      createdBy: photo.created_by || '',
      updatedBy: photo.updated_by || '',
      archivedBy: photo.archived_by || '',
    })),
  )
}

function triggerDownload(buffer, filename) {
  const blob = new Blob(
    [buffer],
    {
      type:
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    },
  )

  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')

  anchor.href = url
  anchor.download = filename

  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()

  window.setTimeout(() => {
    URL.revokeObjectURL(url)
  }, 1000)
}

export async function exportOperationalReport({
  data,
  filters,
  organizationName,
  workspaceName,
  workspaceCode,
}) {
  const excelModule = await import('exceljs')
  const ExcelJS = excelModule.default ?? excelModule

  const workbook = new ExcelJS.Workbook()

  workbook.creator = 'ShiftBridge Web'
  workbook.created = new Date()
  workbook.modified = new Date()

  addSummarySheet({
    workbook,
    data,
    filters,
    organizationName,
    workspaceName,
    workspaceCode,
  })

  addHandoversSheet(workbook, data.handovers)
  addActionsSheet(workbook, data.actions)
  addActionWorkflowSheet(workbook, data.actionEvents ?? [])
  addSafetySheet(workbook, data.safety, data.photos)
  addEquipmentSheet(workbook, data.equipment)
  addPhotoSheet(workbook, data.photos)

  const buffer = await workbook.xlsx.writeBuffer()

  const workspaceToken = sanitizeFilename(
    workspaceCode || workspaceName || 'Workspace',
  )

  const filename =
    `ShiftBridge_Report_${workspaceToken}_${timestampForFilename()}.xlsx`

  triggerDownload(buffer, filename)

  return filename
}
