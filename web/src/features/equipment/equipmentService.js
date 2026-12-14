import { supabase } from '../../lib/supabase/client'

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

function requireClient() {
  if (!supabase) {
    throw new Error('Supabase environment is not configured.')
  }

  return supabase
}

function cleanOptional(value) {
  const trimmed = String(value ?? '').trim()
  return trimmed || null
}

function normalizeObservedAt(value) {
  const parsed = new Date(value)

  if (Number.isNaN(parsed.getTime())) {
    throw new Error('Observation date/time is invalid.')
  }

  return parsed.toISOString()
}

export async function listEquipmentRecords(workspaceId) {
  const client = requireClient()

  const { data, error } = await client
    .from('equipment_status_records')
    .select(equipmentColumns)
    .eq('workspace_id', workspaceId)
    .is('archived_at', null)
    .order('observed_at', { ascending: false })
    .order('created_at', { ascending: false })

  if (error) throw error

  return data ?? []
}

export async function createEquipmentRecord({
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
  userId,
}) {
  const client = requireClient()

  const { data, error } = await client
    .from('equipment_status_records')
    .insert({
      workspace_id: workspaceId,
      observed_at: normalizeObservedAt(observedAt),
      equipment_name: equipmentName.trim(),
      asset_code: cleanOptional(assetCode),
      equipment_type: cleanOptional(equipmentType),
      operational_area: cleanOptional(operationalArea),
      operator_pic: cleanOptional(operatorPic),
      condition,
      workflow_status: 'active',
      notes: cleanOptional(notes),
      is_critical: Boolean(isCritical),
      created_by: userId,
      updated_by: userId,
    })
    .select(equipmentColumns)
    .single()

  if (error) throw error

  return data
}

export async function updateEquipmentRecord({
  id,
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
}) {
  const client = requireClient()

  const { data, error } = await client
    .from('equipment_status_records')
    .update({
      observed_at: normalizeObservedAt(observedAt),
      equipment_name: equipmentName.trim(),
      asset_code: cleanOptional(assetCode),
      equipment_type: cleanOptional(equipmentType),
      operational_area: cleanOptional(operationalArea),
      operator_pic: cleanOptional(operatorPic),
      condition,
      notes: cleanOptional(notes),
      is_critical: Boolean(isCritical),
    })
    .eq('id', id)
    .eq('workspace_id', workspaceId)
    .eq('workflow_status', 'active')
    .is('archived_at', null)
    .select(equipmentColumns)
    .single()

  if (error) throw error

  return data
}

export async function setEquipmentWorkflow({
  id,
  workspaceId,
  workflowStatus,
}) {
  const client = requireClient()

  const { data, error } = await client
    .from('equipment_status_records')
    .update({
      workflow_status: workflowStatus,
    })
    .eq('id', id)
    .eq('workspace_id', workspaceId)
    .is('archived_at', null)
    .select(equipmentColumns)
    .single()

  if (error) throw error

  return data
}

export async function archiveEquipmentRecord({
  id,
  workspaceId,
}) {
  const client = requireClient()

  const { data, error } = await client
    .from('equipment_status_records')
    .update({
      archived_at: new Date().toISOString(),
    })
    .eq('id', id)
    .eq('workspace_id', workspaceId)
    .is('archived_at', null)
    .select(equipmentColumns)
    .single()

  if (error) throw error

  return data
}