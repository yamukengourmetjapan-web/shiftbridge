import { supabase } from '../../lib/supabase/client'

export async function loadTenantSnapshot(userId) {
  if (!supabase || !userId) {
    return { status: 'needs_onboarding' }
  }

  const { data: memberships, error: membershipError } = await supabase
    .from('organization_members')
    .select('organization_id, role, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: true })
    .limit(1)

  if (membershipError) throw membershipError

  const membership = memberships?.[0]

  if (!membership) {
    return { status: 'needs_onboarding' }
  }

  const [organizationResult, workspaceResult] = await Promise.all([
    supabase
      .from('organizations')
      .select('id, name, slug, created_at')
      .eq('id', membership.organization_id)
      .single(),
    supabase
      .from('workspaces')
      .select('id, organization_id, name, code, is_active, created_at')
      .eq('organization_id', membership.organization_id)
      .eq('is_active', true)
      .order('created_at', { ascending: true }),
  ])

  if (organizationResult.error) throw organizationResult.error
  if (workspaceResult.error) throw workspaceResult.error

  const workspaces = workspaceResult.data ?? []

  return {
    status: 'ready',
    membership,
    organization: organizationResult.data,
    workspaces,
  }
}

export async function bootstrapOrganization({
  organizationName,
  workspaceName,
  workspaceCode,
}) {
  if (!supabase) {
    throw new Error('Supabase environment is not configured.')
  }

  const { data, error } = await supabase.rpc('bootstrap_organization', {
    p_organization_name: organizationName.trim(),
    p_workspace_name: workspaceName.trim(),
    p_workspace_code: workspaceCode.trim() || null,
  })

  if (error) throw error

  return Array.isArray(data) ? data[0] ?? null : data
}
export async function createWorkspace({
  organizationId,
  name,
  code,
}) {
  if (!supabase) {
    throw new Error('Supabase environment is not configured.')
  }

  if (!organizationId) {
    throw new Error('Organization is required.')
  }

  const { data, error } = await supabase.rpc('create_workspace', {
    p_organization_id: organizationId,
    p_name: name.trim(),
    p_code: code.trim() || null,
  })

  if (error) throw error

  return Array.isArray(data) ? data[0] ?? null : data
}
export async function deactivateWorkspace(workspaceId) {
  if (!supabase) {
    throw new Error('Supabase environment is not configured.')
  }

  if (!workspaceId) {
    throw new Error('Workspace is required.')
  }

  const { data, error } = await supabase.rpc(
    'deactivate_workspace',
    {
      p_workspace_id: workspaceId,
    },
  )

  if (error) throw error

  return Array.isArray(data) ? data[0] ?? null : data
}
