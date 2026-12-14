-- ============================================================
-- SHIFTBRIDGE WEB
-- PHASE 1L-A1 - SECURE WORKSPACE CREATION FOUNDATION
-- ============================================================
--
-- Goal:
-- Allow Owner/Admin to create additional workspaces inside
-- their existing organization without granting direct browser
-- INSERT/UPDATE/DELETE privileges on public.workspaces.
--
-- Member/Viewer remain unable to create workspaces.
-- Existing onboarding RPC remains unchanged.
-- Existing workspace RLS remains authoritative.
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
-- 2. CONTROLLED CREATE WORKSPACE RPC
-- ============================================================

create or replace function public.create_workspace(
    p_organization_id uuid,
    p_name text,
    p_code text default null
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
    v_role text;
    v_name text;
    v_code text;
    v_workspace_id uuid;
begin
    v_user_id := (select auth.uid());

    if v_user_id is null then
        raise exception using
            errcode = '42501',
            message = 'Authentication required.';
    end if;

    if p_organization_id is null then
        raise exception using
            errcode = '22023',
            message = 'Organization is required.';
    end if;

    select m.role
    into v_role
    from public.organization_members m
    where m.organization_id = p_organization_id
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
            message = 'Only Owner or Admin may create workspaces.';
    end if;

    v_name := pg_catalog.btrim(
        pg_catalog.coalesce(p_name, '')
    );

    v_code := nullif(
        pg_catalog.upper(
            pg_catalog.btrim(
                pg_catalog.coalesce(p_code, '')
            )
        ),
        ''
    );

    if pg_catalog.char_length(v_name) not between 2 and 120 then
        raise exception using
            errcode = '22023',
            message = 'Workspace name must be between 2 and 120 characters.';
    end if;

    if v_code is not null
       and pg_catalog.char_length(v_code) not between 1 and 40 then
        raise exception using
            errcode = '22023',
            message = 'Workspace code must be between 1 and 40 characters.';
    end if;

    if v_code is not null
       and exists (
            select 1
            from public.workspaces w
            where w.organization_id = p_organization_id
              and pg_catalog.upper(
                    pg_catalog.btrim(
                        pg_catalog.coalesce(w.code, '')
                    )
                  ) = v_code
       ) then
        raise exception using
            errcode = '23505',
            message = 'Workspace code already exists in this organization.';
    end if;

    insert into public.workspaces (
        organization_id,
        name,
        code,
        is_active,
        created_by
    )
    values (
        p_organization_id,
        v_name,
        v_code,
        true,
        v_user_id
    )
    returning id
    into v_workspace_id;

    return query
    select
        w.id,
        w.organization_id,
        w.name,
        w.code,
        w.is_active
    from public.workspaces w
    where w.id = v_workspace_id;
end;
$$;


-- ============================================================
-- 3. RPC PRIVILEGES
-- ============================================================

revoke all
on function public.create_workspace(uuid, text, text)
from public;

revoke all
on function public.create_workspace(uuid, text, text)
from anon;

revoke all
on function public.create_workspace(uuid, text, text)
from authenticated;

grant execute
on function public.create_workspace(uuid, text, text)
to authenticated;


-- ============================================================
-- 4. SECURITY ASSERTIONS
-- ============================================================

do $$
begin
    if has_function_privilege(
        'anon',
        'public.create_workspace(uuid,text,text)',
        'EXECUTE'
    ) then
        raise exception
            'WORKSPACE SECURITY ASSERTION FAILED: anon can execute create_workspace';
    end if;

    if not has_function_privilege(
        'authenticated',
        'public.create_workspace(uuid,text,text)',
        'EXECUTE'
    ) then
        raise exception
            'WORKSPACE SECURITY ASSERTION FAILED: authenticated cannot execute create_workspace';
    end if;

    if has_table_privilege(
        'authenticated',
        'public.workspaces',
        'INSERT'
    ) then
        raise exception
            'WORKSPACE SECURITY ASSERTION FAILED: authenticated has direct workspaces INSERT';
    end if;

    if has_table_privilege(
        'authenticated',
        'public.workspaces',
        'UPDATE'
    ) then
        raise exception
            'WORKSPACE SECURITY ASSERTION FAILED: authenticated has direct workspaces UPDATE';
    end if;

    if has_table_privilege(
        'authenticated',
        'public.workspaces',
        'DELETE'
    ) then
        raise exception
            'WORKSPACE SECURITY ASSERTION FAILED: authenticated has direct workspaces DELETE';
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
        'public.create_workspace(uuid,text,text)',
        'EXECUTE'
    ) as authenticated_create_rpc,

    has_function_privilege(
        'anon',
        'public.create_workspace(uuid,text,text)',
        'EXECUTE'
    ) as anon_create_rpc,

    has_table_privilege(
        'authenticated',
        'public.workspaces',
        'INSERT'
    ) as direct_workspace_insert,

    has_table_privilege(
        'authenticated',
        'public.workspaces',
        'UPDATE'
    ) as direct_workspace_update,

    has_table_privilege(
        'authenticated',
        'public.workspaces',
        'DELETE'
    ) as direct_workspace_delete;