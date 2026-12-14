-- ============================================================
-- SHIFTBRIDGE WEB
-- PHASE 1C - SECURITY FOUNDATION SMOKE TEST
--
-- READ-ONLY TEST.
-- This script does not create, update, or delete application data.
-- ============================================================

with security_checks as (

    -- --------------------------------------------------------
    -- RLS
    -- --------------------------------------------------------

    select
        'RLS: profiles' as check_name,
        (
            select c.relrowsecurity
            from pg_class c
            join pg_namespace n on n.oid = c.relnamespace
            where n.nspname = 'public'
              and c.relname = 'profiles'
        ) as passed

    union all

    select
        'RLS: organizations',
        (
            select c.relrowsecurity
            from pg_class c
            join pg_namespace n on n.oid = c.relnamespace
            where n.nspname = 'public'
              and c.relname = 'organizations'
        )

    union all

    select
        'RLS: organization_members',
        (
            select c.relrowsecurity
            from pg_class c
            join pg_namespace n on n.oid = c.relnamespace
            where n.nspname = 'public'
              and c.relname = 'organization_members'
        )

    union all

    select
        'RLS: workspaces',
        (
            select c.relrowsecurity
            from pg_class c
            join pg_namespace n on n.oid = c.relnamespace
            where n.nspname = 'public'
              and c.relname = 'workspaces'
        )


    -- --------------------------------------------------------
    -- ANON MUST HAVE NO TABLE READ ACCESS
    -- --------------------------------------------------------

    union all

    select
        'ANON blocked: profiles SELECT',
        not has_table_privilege(
            'anon',
            'public.profiles',
            'SELECT'
        )

    union all

    select
        'ANON blocked: organizations SELECT',
        not has_table_privilege(
            'anon',
            'public.organizations',
            'SELECT'
        )

    union all

    select
        'ANON blocked: organization_members SELECT',
        not has_table_privilege(
            'anon',
            'public.organization_members',
            'SELECT'
        )

    union all

    select
        'ANON blocked: workspaces SELECT',
        not has_table_privilege(
            'anon',
            'public.workspaces',
            'SELECT'
        )


    -- --------------------------------------------------------
    -- AUTHENTICATED READ BASELINE
    -- --------------------------------------------------------

    union all

    select
        'AUTH grant: profiles SELECT',
        has_table_privilege(
            'authenticated',
            'public.profiles',
            'SELECT'
        )

    union all

    select
        'AUTH grant: organizations SELECT',
        has_table_privilege(
            'authenticated',
            'public.organizations',
            'SELECT'
        )

    union all

    select
        'AUTH grant: organization_members SELECT',
        has_table_privilege(
            'authenticated',
            'public.organization_members',
            'SELECT'
        )

    union all

    select
        'AUTH grant: workspaces SELECT',
        has_table_privilege(
            'authenticated',
            'public.workspaces',
            'SELECT'
        )


    -- --------------------------------------------------------
    -- FAIL-CLOSED WRITE BASELINE
    -- --------------------------------------------------------

    union all

    select
        'AUTH blocked: organizations INSERT',
        not has_table_privilege(
            'authenticated',
            'public.organizations',
            'INSERT'
        )

    union all

    select
        'AUTH blocked: organizations DELETE',
        not has_table_privilege(
            'authenticated',
            'public.organizations',
            'DELETE'
        )

    union all

    select
        'AUTH blocked: membership INSERT',
        not has_table_privilege(
            'authenticated',
            'public.organization_members',
            'INSERT'
        )

    union all

    select
        'AUTH blocked: membership DELETE',
        not has_table_privilege(
            'authenticated',
            'public.organization_members',
            'DELETE'
        )

    union all

    select
        'AUTH blocked: workspaces INSERT',
        not has_table_privilege(
            'authenticated',
            'public.workspaces',
            'INSERT'
        )

    union all

    select
        'AUTH blocked: workspaces DELETE',
        not has_table_privilege(
            'authenticated',
            'public.workspaces',
            'DELETE'
        )


    -- --------------------------------------------------------
    -- PRIVATE SCHEMA
    -- --------------------------------------------------------

    union all

    select
        'PRIVATE schema blocked for anon',
        not has_schema_privilege(
            'anon',
            'private',
            'USAGE'
        )

    union all

    select
        'PRIVATE schema usable by authenticated',
        has_schema_privilege(
            'authenticated',
            'private',
            'USAGE'
        )


    -- --------------------------------------------------------
    -- AUTHORIZATION FUNCTIONS
    -- --------------------------------------------------------

    union all

    select
        'ANON blocked: is_org_member',
        not has_function_privilege(
            'anon',
            'private.is_org_member(uuid)',
            'EXECUTE'
        )

    union all

    select
        'AUTH execute: is_org_member',
        has_function_privilege(
            'authenticated',
            'private.is_org_member(uuid)',
            'EXECUTE'
        )

    union all

    select
        'AUTH execute: is_org_admin',
        has_function_privilege(
            'authenticated',
            'private.is_org_admin(uuid)',
            'EXECUTE'
        )

    union all

    select
        'AUTH execute: can_access_workspace',
        has_function_privilege(
            'authenticated',
            'private.can_access_workspace(uuid)',
            'EXECUTE'
        )


    -- --------------------------------------------------------
    -- REQUIRED POLICIES
    -- --------------------------------------------------------

    union all

    select
        'POLICY: profiles_select_own',
        exists (
            select 1
            from pg_policies
            where schemaname = 'public'
              and tablename = 'profiles'
              and policyname = 'profiles_select_own'
        )

    union all

    select
        'POLICY: profiles_update_own',
        exists (
            select 1
            from pg_policies
            where schemaname = 'public'
              and tablename = 'profiles'
              and policyname = 'profiles_update_own'
        )

    union all

    select
        'POLICY: organizations_select_member',
        exists (
            select 1
            from pg_policies
            where schemaname = 'public'
              and tablename = 'organizations'
              and policyname = 'organizations_select_member'
        )

    union all

    select
        'POLICY: organization_members_select',
        exists (
            select 1
            from pg_policies
            where schemaname = 'public'
              and tablename = 'organization_members'
              and policyname = 'organization_members_select'
        )

    union all

    select
        'POLICY: workspaces_select_member',
        exists (
            select 1
            from pg_policies
            where schemaname = 'public'
              and tablename = 'workspaces'
              and policyname = 'workspaces_select_member'
        )


    -- --------------------------------------------------------
    -- AUTH PROFILE TRIGGER
    -- --------------------------------------------------------

    union all

    select
        'TRIGGER: on_auth_user_created',
        exists (
            select 1
            from pg_trigger t
            join pg_class c
              on c.oid = t.tgrelid
            join pg_namespace n
              on n.oid = c.relnamespace
            where n.nspname = 'auth'
              and c.relname = 'users'
              and t.tgname = 'on_auth_user_created'
              and not t.tgisinternal
        )

)

select
    check_name,
    case
        when passed then 'PASS'
        else 'FAIL'
    end as status
from security_checks
order by
    case when passed then 1 else 0 end,
    check_name;
