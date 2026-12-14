-- ============================================================
-- ShiftBridge Web
-- Phase 1K-A.1 - Invitation Role Boundary Hardening
--
-- Owner:
-- - may invite Admin, Member, Viewer
-- - may revoke Admin, Member, Viewer invitations
--
-- Admin:
-- - may invite Member, Viewer only
-- - may revoke Member, Viewer invitations only
-- - cannot create/revoke Admin invitations
--
-- Direct table mutation remains blocked.
-- ============================================================

-- ============================================================
-- 1. HARDEN CREATE INVITATION RPC
-- ============================================================

create or replace function public.create_organization_invitation(
    p_organization_id uuid,
    p_email text,
    p_role text
)
returns table (
    invitation_id uuid,
    organization_id uuid,
    invitee_email text,
    invited_role text,
    status text,
    created_at timestamptz,
    expires_at timestamptz
)
language plpgsql
security definer
set search_path = pg_catalog, public, private, auth
as $$
declare
    v_user_id uuid := (select auth.uid());
    v_actor_role text;
    v_email text := lower(btrim(p_email));
    v_role text := lower(btrim(p_role));
    v_id uuid;
begin
    if v_user_id is null then
        raise exception
            'Authentication required';
    end if;

    select m.role
    into v_actor_role
    from public.organization_members m
    where m.organization_id =
        p_organization_id
      and m.user_id =
        v_user_id;

    if not found
       or v_actor_role not in (
           'owner',
           'admin'
       ) then
        raise exception
            'Organization administration access required';
    end if;

    if (
        v_email is null
        or char_length(v_email) < 3
        or char_length(v_email) > 320
        or position('@' in v_email) <= 1
    ) then
        raise exception
            'A valid invitation email is required';
    end if;

    if v_role not in (
        'admin',
        'member',
        'viewer'
    ) then
        raise exception
            'Invitation role must be admin, member, or viewer';
    end if;

    if (
        v_actor_role = 'admin'
        and v_role = 'admin'
    ) then
        raise exception
            'Admin may invite only Member or Viewer roles';
    end if;

    if exists (
        select 1
        from auth.users u
        join public.organization_members m
          on m.user_id = u.id
        where lower(btrim(u.email)) =
            v_email
          and m.organization_id =
              p_organization_id
    ) then
        raise exception
            'User is already a member of this organization';
    end if;

    insert into public.organization_invitations (
        organization_id,
        invitee_email,
        invited_role,
        created_by
    )
    values (
        p_organization_id,
        v_email,
        v_role,
        v_user_id
    )
    returning id into v_id;

    return query
    select
        i.id,
        i.organization_id,
        i.invitee_email,
        i.invited_role,
        i.status,
        i.created_at,
        i.expires_at
    from public.organization_invitations i
    where i.id = v_id;
end;
$$;

revoke all on function public.create_organization_invitation(
    uuid,
    text,
    text
)
from public, anon, authenticated;

grant execute on function public.create_organization_invitation(
    uuid,
    text,
    text
)
to authenticated;

-- ============================================================
-- 2. HARDEN INVITATION REVOKE RPC
-- ============================================================

create or replace function public.revoke_organization_invitation(
    p_invitation_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
declare
    v_actor_id uuid := (select auth.uid());
    v_actor_role text;
    v_organization_id uuid;
    v_invited_role text;
begin
    if v_actor_id is null then
        raise exception
            'Authentication required';
    end if;

    select
        i.organization_id,
        i.invited_role
    into
        v_organization_id,
        v_invited_role
    from public.organization_invitations i
    where i.id =
        p_invitation_id
      and i.status =
        'pending'
    for update;

    if not found then
        raise exception
            'Pending invitation not found';
    end if;

    select m.role
    into v_actor_role
    from public.organization_members m
    where m.organization_id =
        v_organization_id
      and m.user_id =
        v_actor_id;

    if not found
       or v_actor_role not in (
           'owner',
           'admin'
       ) then
        raise exception
            'Organization administration access required';
    end if;

    if (
        v_actor_role = 'admin'
        and v_invited_role = 'admin'
    ) then
        raise exception
            'Admin cannot revoke an Admin invitation';
    end if;

    update public.organization_invitations
    set
        status = 'revoked',
        revoked_at = now()
    where id =
        p_invitation_id;

    return true;
end;
$$;

revoke all on function public.revoke_organization_invitation(
    uuid
)
from public, anon, authenticated;

grant execute on function public.revoke_organization_invitation(
    uuid
)
to authenticated;

-- ============================================================
-- 3. SECURITY REGRESSION ASSERTIONS
-- ============================================================

do $$
begin
    if has_table_privilege(
        'authenticated',
        'public.organization_members',
        'INSERT'
    ) then
        raise exception
            'DIRECT MEMBERSHIP INSERT REGRESSION';
    end if;

    if has_table_privilege(
        'authenticated',
        'public.organization_members',
        'UPDATE'
    ) then
        raise exception
            'DIRECT MEMBERSHIP UPDATE REGRESSION';
    end if;

    if has_table_privilege(
        'authenticated',
        'public.organization_members',
        'DELETE'
    ) then
        raise exception
            'DIRECT MEMBERSHIP DELETE REGRESSION';
    end if;

    if has_table_privilege(
        'authenticated',
        'public.organization_invitations',
        'INSERT'
    ) then
        raise exception
            'DIRECT INVITATION INSERT REGRESSION';
    end if;

    if has_table_privilege(
        'authenticated',
        'public.organization_invitations',
        'UPDATE'
    ) then
        raise exception
            'DIRECT INVITATION UPDATE REGRESSION';
    end if;

    if not has_function_privilege(
        'authenticated',
        'public.create_organization_invitation(uuid,text,text)',
        'EXECUTE'
    ) then
        raise exception
            'CREATE INVITATION RPC REGRESSION';
    end if;

    if not has_function_privilege(
        'authenticated',
        'public.revoke_organization_invitation(uuid)',
        'EXECUTE'
    ) then
        raise exception
            'REVOKE INVITATION RPC REGRESSION';
    end if;

    if has_function_privilege(
        'anon',
        'public.create_organization_invitation(uuid,text,text)',
        'EXECUTE'
    ) then
        raise exception
            'ANON CREATE INVITATION MUST REMAIN BLOCKED';
    end if;

    if has_function_privilege(
        'anon',
        'public.revoke_organization_invitation(uuid)',
        'EXECUTE'
    ) then
        raise exception
            'ANON REVOKE INVITATION MUST REMAIN BLOCKED';
    end if;
end;
$$;

-- ============================================================
-- 4. VERIFICATION RESULT
-- ============================================================

select
    not has_table_privilege(
        'authenticated',
        'public.organization_members',
        'INSERT'
    ) as member_insert_blocked,

    not has_table_privilege(
        'authenticated',
        'public.organization_members',
        'UPDATE'
    ) as member_update_blocked,

    not has_table_privilege(
        'authenticated',
        'public.organization_members',
        'DELETE'
    ) as member_delete_blocked,

    not has_table_privilege(
        'authenticated',
        'public.organization_invitations',
        'INSERT'
    ) as invite_insert_blocked,

    not has_table_privilege(
        'authenticated',
        'public.organization_invitations',
        'UPDATE'
    ) as invite_update_blocked,

    has_function_privilege(
        'authenticated',
        'public.create_organization_invitation(uuid,text,text)',
        'EXECUTE'
    ) as invite_create_ready,

    has_function_privilege(
        'authenticated',
        'public.revoke_organization_invitation(uuid)',
        'EXECUTE'
    ) as invite_revoke_ready,

    not has_function_privilege(
        'anon',
        'public.create_organization_invitation(uuid,text,text)',
        'EXECUTE'
    ) as anon_create_blocked,

    not has_function_privilege(
        'anon',
        'public.revoke_organization_invitation(uuid)',
        'EXECUTE'
    ) as anon_revoke_blocked;
