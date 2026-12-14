import { supabase } from '../../lib/supabase/client'

function requireClient() {
  if (!supabase) {
    throw new Error('Supabase environment is not configured.')
  }
}

export async function listOrganizationTeam(
  organizationId,
) {
  requireClient()

  const { data, error } = await supabase.rpc(
    'list_organization_team',
    {
      p_organization_id: organizationId,
    },
  )

  if (error) throw error

  return data ?? []
}

export async function listOrganizationInvitations(
  organizationId,
) {
  requireClient()

  const { data, error } = await supabase.rpc(
    'list_organization_invitations',
    {
      p_organization_id: organizationId,
    },
  )

  if (error) throw error

  return data ?? []
}

export async function createOrganizationInvitation({
  organizationId,
  email,
  role,
}) {
  requireClient()

  const { data, error } = await supabase.rpc(
    'create_organization_invitation',
    {
      p_organization_id: organizationId,
      p_email: email.trim(),
      p_role: role,
    },
  )

  if (error) throw error

  return data?.[0] ?? null
}

export async function revokeOrganizationInvitation(
  invitationId,
) {
  requireClient()

  const { data, error } = await supabase.rpc(
    'revoke_organization_invitation',
    {
      p_invitation_id: invitationId,
    },
  )

  if (error) throw error

  return Boolean(data)
}

export async function updateOrganizationMemberRole({
  organizationId,
  userId,
  role,
}) {
  requireClient()

  const { data, error } = await supabase.rpc(
    'update_organization_member_role',
    {
      p_organization_id: organizationId,
      p_user_id: userId,
      p_role: role,
    },
  )

  if (error) throw error

  return data
}

export async function removeOrganizationMember({
  organizationId,
  userId,
}) {
  requireClient()

  const { data, error } = await supabase.rpc(
    'remove_organization_member',
    {
      p_organization_id: organizationId,
      p_user_id: userId,
    },
  )

  if (error) throw error

  return Boolean(data)
}

export async function listMyPendingInvitations() {
  requireClient()

  const { data, error } = await supabase.rpc(
    'list_my_pending_invitations',
  )

  if (error) throw error

  return data ?? []
}

export async function acceptOrganizationInvitation(
  invitationId,
) {
  requireClient()

  const { data, error } = await supabase.rpc(
    'accept_organization_invitation',
    {
      p_invitation_id: invitationId,
    },
  )

  if (error) throw error

  return data?.[0] ?? null
}
