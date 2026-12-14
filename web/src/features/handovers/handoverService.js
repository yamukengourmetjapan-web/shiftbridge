import { supabase } from '../../lib/supabase/client'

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

export async function listHandovers(workspaceId) {
  const client = requireClient()

  const { data, error } = await client
    .from('handovers')
    .select(handoverColumns)
    .eq('workspace_id', workspaceId)
    .is('archived_at', null)
    .order('handover_date', { ascending: false })
    .order('created_at', { ascending: false })

  if (error) {
    throw error
  }

  return data ?? []
}

export async function createHandover({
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
  userId,
}) {
  const client = requireClient()

  const { data, error } = await client
    .from('handovers')
    .insert({
      workspace_id: workspaceId,
      handover_date: handoverDate,
      shift_label: shiftLabel.trim(),
      title: title.trim(),
      summary: cleanOptional(summary),
      operational_area: cleanOptional(operationalArea),
      shift_pic: cleanOptional(shiftPic),
      operational_condition: operationalCondition || 'normal',
      next_shift_focus: cleanOptional(nextShiftFocus),
      is_critical: Boolean(isCritical),
      status: 'open',
      created_by: userId,
      updated_by: userId,
    })
    .select(handoverColumns)
    .single()

  if (error) {
    throw error
  }

  return data
}

export async function updateHandoverDetails({
  id,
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
}) {
  const client = requireClient()

  const { data, error } = await client
    .from('handovers')
    .update({
      handover_date: handoverDate,
      shift_label: shiftLabel.trim(),
      title: title.trim(),
      summary: cleanOptional(summary),
      operational_area: cleanOptional(operationalArea),
      shift_pic: cleanOptional(shiftPic),
      operational_condition: operationalCondition || 'normal',
      next_shift_focus: cleanOptional(nextShiftFocus),
      is_critical: Boolean(isCritical),
    })
    .eq('id', id)
    .eq('workspace_id', workspaceId)
    .eq('status', 'open')
    .is('archived_at', null)
    .select(handoverColumns)
    .single()

  if (error) {
    throw error
  }

  return data
}

export async function setHandoverStatus({ id, workspaceId, status }) {
  const client = requireClient()

  const { data, error } = await client
    .from('handovers')
    .update({ status })
    .eq('id', id)
    .eq('workspace_id', workspaceId)
    .is('archived_at', null)
    .select(handoverColumns)
    .single()

  if (error) {
    throw error
  }

  return data
}

export async function archiveHandover({ id, workspaceId }) {
  const client = requireClient()

  const { data, error } = await client
    .from('handovers')
    .update({ archived_at: new Date().toISOString() })
    .eq('id', id)
    .eq('workspace_id', workspaceId)
    .is('archived_at', null)
    .select(handoverColumns)
    .single()

  if (error) {
    throw error
  }

  return data
}