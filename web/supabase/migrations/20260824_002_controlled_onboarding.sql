begin;

-- ============================================================
-- SHIFTBRIDGE WEB
-- PHASE 1D-B - CONTROLLED ORGANIZATION + WORKSPACE ONBOARDING
--
-- Goal:
-- Allow an authenticated, non-anonymous user with no existing
-- organization membership to atomically create:
--   1) their first organization
--   2) their owner membership
--   3) their first workspace
--
-- Direct INSERT privileges on tenant tables remain revoked.
-- ============================================================

create or replace function public.bootstrap_organization(
    p_organization_name text,
    p_workspace_name text,
    p_workspace_code text default null
)
returns table (
    organization_id uuid,
    organization_name text,
    organization_slug text,
    workspace_id uuid,
    workspace_name text,
    workspace_code text,
    member_role text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_user_id uuid;
    v_organization_name text;
    v_workspace_name text;
    v_workspace_code text;
    v_slug_base text;
    v_slug text;
    v_organization_id uuid;
    v_workspace_id uuid;
begin
    v_user_id := (select auth.uid());

    if v_user_id is null then
        raise exception using
            errcode = '42501',
            message = 'Authentication required.';
    end if;

    if coalesce(
        (((select auth.jwt()) ->> 'is_anonymous')::boolean),
        false
    ) then
        raise exception using
            errcode = '42501',
            message = 'Permanent authenticated account required.';
    end if;

    -- Serialize bootstrap attempts for this user so concurrent retries
    -- cannot create duplicate first organizations.
    perform pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended(v_user_id::text, 0)
    );

    if exists (
        select 1
        from public.organization_members m
        where m.user_id = v_user_id
    ) then
        raise exception using
            errcode = 'P0001',
            message = 'Organization onboarding has already been completed for this account.';
    end if;

    v_organization_name := pg_catalog.btrim(coalesce(p_organization_name, ''));
    v_workspace_name := pg_catalog.btrim(coalesce(p_workspace_name, ''));
    v_workspace_code := nullif(
        pg_catalog.upper(pg_catalog.btrim(coalesce(p_workspace_code, ''))),
        ''
    );

    if pg_catalog.char_length(v_organization_name) not between 2 and 120 then
        raise exception using
            errcode = '22023',
            message = 'Organization name must be between 2 and 120 characters.';
    end if;

    if pg_catalog.char_length(v_workspace_name) not between 2 and 120 then
        raise exception using
            errcode = '22023',
            message = 'Workspace name must be between 2 and 120 characters.';
    end if;

    if v_workspace_code is not null
       and pg_catalog.char_length(v_workspace_code) not between 1 and 40 then
        raise exception using
            errcode = '22023',
            message = 'Workspace code must be between 1 and 40 characters.';
    end if;

    v_slug_base := pg_catalog.lower(v_organization_name);
    v_slug_base := pg_catalog.regexp_replace(v_slug_base, '[^a-z0-9]+', '-', 'g');
    v_slug_base := pg_catalog.regexp_replace(v_slug_base, '(^-+|-+$)', '', 'g');

    if pg_catalog.char_length(v_slug_base) < 3 then
        v_slug_base := 'org';
    end if;

    v_slug_base := pg_catalog.left(v_slug_base, 48);
    v_slug_base := pg_catalog.regexp_replace(v_slug_base, '-+$', '', 'g');

    if pg_catalog.char_length(v_slug_base) < 3 then
        v_slug_base := 'org';
    end if;

    v_slug := v_slug_base
        || '-'
        || pg_catalog.left(
            pg_catalog.replace(pg_catalog.gen_random_uuid()::text, '-', ''),
            8
        );

    insert into public.organizations (
        name,
        slug,
        created_by
    )
    values (
        v_organization_name,
        v_slug,
        v_user_id
    )
    returning id into v_organization_id;

    insert into public.organization_members (
        organization_id,
        user_id,
        role,
        created_by
    )
    values (
        v_organization_id,
        v_user_id,
        'owner',
        v_user_id
    );

    insert into public.workspaces (
        organization_id,
        name,
        code,
        created_by
    )
    values (
        v_organization_id,
        v_workspace_name,
        v_workspace_code,
        v_user_id
    )
    returning id into v_workspace_id;

    return query
    select
        v_organization_id,
        v_organization_name,
        v_slug,
        v_workspace_id,
        v_workspace_name,
        v_workspace_code,
        'owner'::text;
end;
$$;

revoke all on function public.bootstrap_organization(text, text, text)
    from public;

revoke all on function public.bootstrap_organization(text, text, text)
    from anon;

revoke all on function public.bootstrap_organization(text, text, text)
    from authenticated;

grant execute on function public.bootstrap_organization(text, text, text)
    to authenticated;

-- ============================================================
-- SECURITY ASSERTIONS
-- ============================================================

do $$
begin
    if has_function_privilege(
        'anon',
        'public.bootstrap_organization(text,text,text)',
        'EXECUTE'
    ) then
        raise exception
            'SECURITY ASSERTION FAILED: anon can execute bootstrap_organization';
    end if;

    if not has_function_privilege(
        'authenticated',
        'public.bootstrap_organization(text,text,text)',
        'EXECUTE'
    ) then
        raise exception
            'SECURITY ASSERTION FAILED: authenticated cannot execute bootstrap_organization';
    end if;

    if has_table_privilege(
        'authenticated',
        'public.organizations',
        'INSERT'
    ) then
        raise exception
            'SECURITY ASSERTION FAILED: authenticated has direct organizations INSERT';
    end if;

    if has_table_privilege(
        'authenticated',
        'public.organization_members',
        'INSERT'
    ) then
        raise exception
            'SECURITY ASSERTION FAILED: authenticated has direct organization_members INSERT';
    end if;

    if has_table_privilege(
        'authenticated',
        'public.workspaces',
        'INSERT'
    ) then
        raise exception
            'SECURITY ASSERTION FAILED: authenticated has direct workspaces INSERT';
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
        'public.bootstrap_organization(text,text,text)',
        'EXECUTE'
    ) as authenticated_rpc_execute,
    has_function_privilege(
        'anon',
        'public.bootstrap_organization(text,text,text)',
        'EXECUTE'
    ) as anon_rpc_execute,
    has_table_privilege(
        'authenticated',
        'public.organizations',
        'INSERT'
    ) as direct_organizations_insert,
    has_table_privilege(
        'authenticated',
        'public.organization_members',
        'INSERT'
    ) as direct_members_insert,
    has_table_privilege(
        'authenticated',
        'public.workspaces',
        'INSERT'
    ) as direct_workspaces_insert;
