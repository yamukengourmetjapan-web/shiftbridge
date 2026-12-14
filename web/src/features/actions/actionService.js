import { supabase } from '../../lib/supabase/client'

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

const sourceColumns = [
  'id',
  'workspace_id',
  'handover_date',
  'shift_label',
  'title',
  'operational_area',
  'operational_condition',
  'status',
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

export async function listActions(workspaceId) {
  const client = requireClient()

  const { data, error } = await client
    .from('handover_actions')
    .select(actionColumns)
    .eq('workspace_id', workspaceId)
    .is('archived_at', null)
    .order('status', { ascending: true })
    .order('due_date', { ascending: true, nullsFirst: false })
    .order('created_at', { ascending: false })

  if (error) {
    throw error
  }

  return data ?? []
}

export async function listActionSources(workspaceId) {
  const client = requireClient()

  const { data, error } = await client
    .from('handovers')
    .select(sourceColumns)
    .eq('workspace_id', workspaceId)
    .order('handover_date', { ascending: false })
    .order('created_at', { ascending: false })

  if (error) {
    throw error
  }

  return data ?? []
}

export async function listActionEvents(workspaceId) {
  const client = requireClient()

  const { data, error } = await client
    .from('handover_action_events')
    .select(actionEventColumns)
    .eq('workspace_id', workspaceId)
    .order('created_at', { ascending: false })

  if (error) {
    throw error
  }

  return data ?? []
}

export async function createAction({
  workspaceId,
  handoverId,
  title,
  details,
  ownerName,
  priority,
  dueDate,
  isCritical,
  userId,
}) {
  const client = requireClient()

  const { data, error } = await client
    .from('handover_actions')
    .insert({
      workspace_id: workspaceId,
      handover_id: handoverId,
      title: title.trim(),
      details: cleanOptional(details),
      owner_name: cleanOptional(ownerName),
      priority: priority || 'normal',
      due_date: dueDate || null,
      status: 'open',
      is_critical: Boolean(isCritical),
      created_by: userId,
      updated_by: userId,
    })
    .select(actionColumns)
    .single()

  if (error) {
    throw error
  }

  return data
}

export async function updateActionDetails({
  id,
  workspaceId,
  title,
  details,
  ownerName,
  priority,
  dueDate,
  isCritical,
}) {
  const client = requireClient()

  const { data, error } = await client
    .from('handover_actions')
    .update({
      title: title.trim(),
      details: cleanOptional(details),
      owner_name: cleanOptional(ownerName),
      priority: priority || 'normal',
      due_date: dueDate || null,
      is_critical: Boolean(isCritical),
    })
    .eq('id', id)
    .eq('workspace_id', workspaceId)
    .eq('status', 'open')
    .is('archived_at', null)
    .select(actionColumns)
    .single()

  if (error) {
    throw error
  }

  return data
}

export async function setActionStatus({ id, workspaceId, status }) {
  const client = requireClient()

  const { data, error } = await client
    .from('handover_actions')
    .update({ status })
    .eq('id', id)
    .eq('workspace_id', workspaceId)
    .is('archived_at', null)
    .select(actionColumns)
    .single()

  if (error) {
    throw error
  }

  return data
}

export async function carryForwardAction({
  id,
  targetShiftLabel,
  targetShiftDate,
  reason,
  ownerName,
  dueDate,
}) {
  const client = requireClient()

  const { data, error } = await client
    .rpc('carry_forward_handover_action', {
      p_action_id: id,
      p_target_shift_label: targetShiftLabel.trim(),
      p_target_shift_date: targetShiftDate,
      p_reason: reason.trim(),
      p_owner_name: ownerName.trim(),
      p_due_date: dueDate || null,
    })
    .select(actionColumns)
    .single()

  if (error) {
    throw error
  }

  return data
}

export async function acknowledgeAction({
  id,
  decision,
  note,
  ownerName,
}) {
  const client = requireClient()

  const { data, error } = await client
    .rpc('acknowledge_handover_action', {
      p_action_id: id,
      p_decision: decision,
      p_note: cleanOptional(note),
      p_owner_name: cleanOptional(ownerName),
    })
    .select(actionColumns)
    .single()

  if (error) {
    throw error
  }

  return data
}

export async function archiveAction({ id, workspaceId }) {
  const client = requireClient()

  const { data, error } = await client
    .from('handover_actions')
    .update({ archived_at: new Date().toISOString() })
    .eq('id', id)
    .eq('workspace_id', workspaceId)
    .is('archived_at', null)
    .select(actionColumns)
    .single()

  if (error) {
    throw error
  }

  return data
}
