import { supabase } from '../../lib/supabase/client'

const SETTINGS_FIELDS = [
  'workspace_id',
  'timezone',
  'day_shift_label',
  'day_shift_start',
  'night_shift_label',
  'night_shift_start',
  'report_default_period_days',
  'created_by',
  'updated_by',
  'created_at',
  'updated_at',
].join(', ')

export async function loadWorkspaceSettings(workspaceId) {
  if (!supabase || !workspaceId) {
    throw new Error('Workspace settings cannot be loaded.')
  }

  const { data, error } = await supabase
    .from('workspace_settings')
    .select(SETTINGS_FIELDS)
    .eq('workspace_id', workspaceId)
    .single()

  if (error) throw error

  return data
}

export async function updateWorkspaceSettings({
  workspaceId,
  timezone,
  dayShiftLabel,
  dayShiftStart,
  nightShiftLabel,
  nightShiftStart,
  reportDefaultPeriodDays,
}) {
  if (!supabase || !workspaceId) {
    throw new Error('Workspace settings cannot be updated.')
  }

  const payload = {
    timezone: timezone.trim(),
    day_shift_label: dayShiftLabel.trim(),
    day_shift_start: dayShiftStart,
    night_shift_label: nightShiftLabel.trim(),
    night_shift_start: nightShiftStart,
    report_default_period_days: Number(reportDefaultPeriodDays),
  }

  const { data, error } = await supabase
    .from('workspace_settings')
    .update(payload)
    .eq('workspace_id', workspaceId)
    .select(SETTINGS_FIELDS)
    .single()

  if (error) throw error

  return data
}
