-- ============================================================
-- SHIFTBRIDGE WEB
-- PHASE 1L-A2 - SECURE WORKSPACE DEACTIVATION FOUNDATION
-- ============================================================
--
-- Goals:
-- - Owner/Admin may deactivate an active workspace.
-- - Member/Viewer cannot deactivate workspaces.
-- - Direct browser UPDATE/DELETE on workspaces remains blocked.
-- - The final active workspace in an organization cannot be
--   deactivated.
-- - Operational records are retained; no hard delete occurs.
-- - Existing active-workspace write helpers automatically make
--   deactivated workspaces non-writable.
-- ============================================================

begin;


-- ============================================================
-- 1. KEEP DIRECT WORKSPACE MUTATION BLOCKED
-- ============================================================

revoke insert, update, delete
on public.workspaces
from anon;

revoke insert, update, delete
on public.workspaces
from authenticated;


-- ============================================================
-- 2. CONTROLLED DEACTIVATE WORKSPACE RPC
-- ============================================================

create or replace function public.deactivate_workspace(
    p_workspace_id uuid
)
returns table (
    workspace_id uuid,
    organization_id uuid,
    workspace_name text,
    workspace_code text,
    is_active boolean
)
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_user_id uuid;
    v_organization_id uuid;
    v_role text;
    v_is_active boolean;
    v_active_count bigint;
begin
    v_user_id := (select auth.uid());

    if v_user_id is null then
        raise exception using
            errcode = '42501',
            message = 'Authentication required.';
    end if;

    if p_workspace_id is null then
        raise exception using
            errcode = '22023',
            message = 'Workspace is required.';
    end if;

    select
        w.organization_id,
        w.is_active
    into
        v_organization_id,
        v_is_active
    from public.workspaces w
    where w.id = p_workspace_id;

    if v_organization_id is null then
        raise exception using
            errcode = 'P0002',
            message = 'Workspace not found.';
    end if;

    -- Serialize workspace deactivation inside one organization.
    perform 1
    from public.organizations o
    where o.id = v_organization_id
    for update;

    select m.role
    into v_role
    from public.organization_members m
    where m.organization_id = v_organization_id
      and m.user_id = v_user_id
    limit 1;

    if v_role is null then
        raise exception using
            errcode = '42501',
            message = 'Organization membership required.';
    end if;

    if v_role not in ('owner', 'admin') then
        raise exception using
            errcode = '42501',
            message = 'Only Owner or Admin may deactivate workspaces.';
    end if;

    if v_is_active is not true then
        raise exception using
            errcode = '22023',
            message = 'Workspace is already inactive.';
    end if;

    select count(*)
    into v_active_count
    from public.workspaces w
    where w.organization_id = v_organization_id
      and w.is_active = true;

    if v_active_count <= 1 then
        raise exception using
            errcode = '23514',
            message = 'The final active workspace cannot be deactivated.';
    end if;

    update public.workspaces
    set is_active = false
    where id = p_workspace_id;

    return query
    select
        w.id,
        w.organization_id,
        w.name,
        w.code,
        w.is_active
    from public.workspaces w
    where w.id = p_workspace_id;
end;
$$;


-- ============================================================
-- 3. RPC PRIVILEGES
-- ============================================================

revoke all
on function public.deactivate_workspace(uuid)
from public;

revoke all
on function public.deactivate_workspace(uuid)
from anon;

revoke all
on function public.deactivate_workspace(uuid)
from authenticated;

grant execute
on function public.deactivate_workspace(uuid)
to authenticated;


-- ============================================================
-- 4. SECURITY ASSERTIONS
-- ============================================================

do $$
begin
    if has_function_privilege(
        'anon',
        'public.deactivate_workspace(uuid)',
        'EXECUTE'
    ) then
        raise exception
            'WORKSPACE DEACTIVATION ASSERTION FAILED: anon can execute RPC';
    end if;

    if not has_function_privilege(
        'authenticated',
        'public.deactivate_workspace(uuid)',
        'EXECUTE'
    ) then
        raise exception
            'WORKSPACE DEACTIVATION ASSERTION FAILED: authenticated RPC unavailable';
    end if;

    if has_table_privilege(
        'authenticated',
        'public.workspaces',
        'INSERT'
    ) then
        raise exception
            'WORKSPACE DEACTIVATION ASSERTION FAILED: direct INSERT available';
    end if;

    if has_table_privilege(
        'authenticated',
        'public.workspaces',
        'UPDATE'
    ) then
        raise exception
            'WORKSPACE DEACTIVATION ASSERTION FAILED: direct UPDATE available';
    end if;

    if has_table_privilege(
        'authenticated',
        'public.workspaces',
        'DELETE'
    ) then
        raise exception
            'WORKSPACE DEACTIVATION ASSERTION FAILED: direct DELETE available';
    end if;
end;
$$;

commit;


-- ============================================================
-- VERIFICATION OUTPUT
-- ============================================================

select
    has_function_privilege(
        'authenticated',
        'public.deactivate_workspace(uuid)',
        'EXECUTE'
    ) as authenticated_deactivate_rpc,

    has_function_privilege(
        'anon',
        'public.deactivate_workspace(uuid)',
        'EXECUTE'
    ) as anon_deactivate_rpc,

    has_table_privilege(
        'authenticated',
        'public.workspaces',
        'UPDATE'
    ) as direct_workspace_update,

    has_table_privilege(
        'authenticated',
        'public.workspaces',
        'DELETE'
    ) as direct_workspace_delete,

    (
        select count(*)
        from public.workspaces
        where is_active = true
    ) as current_active_workspaces;