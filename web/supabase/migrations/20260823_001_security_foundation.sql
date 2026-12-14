begin;

-- ============================================================
-- SHIFTBRIDGE WEB
-- PHASE 1C - DATABASE SECURITY FOUNDATION
--
-- Tenant model:
-- Organization = company / PT
-- Workspace    = site / unit / project inside that company
-- ============================================================


-- ============================================================
-- 1. PRIVATE SECURITY SCHEMA
-- ============================================================

create schema if not exists private;

revoke all on schema private from public;
revoke all on schema private from anon;
revoke all on schema private from authenticated;

-- Authenticated users need schema usage only so RLS policies may
-- invoke approved helper functions. The schema itself is not exposed
-- through the Data API.
grant usage on schema private to authenticated;


-- ============================================================
-- 2. PROFILES
-- ============================================================

create table if not exists public.profiles (
    id uuid primary key
        references auth.users(id)
        on delete cascade,

    display_name text
        check (
            display_name is null
            or char_length(trim(display_name)) between 1 and 120
        ),

    avatar_path text,

    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);


-- ============================================================
-- 3. ORGANIZATIONS / TENANTS
-- ============================================================

create table if not exists public.organizations (
    id uuid primary key default gen_random_uuid(),

    name text not null
        check (char_length(trim(name)) between 2 and 120),

    slug text not null unique
        check (
            slug ~ '^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$'
        ),

    created_by uuid not null
        references auth.users(id),

    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);


-- ============================================================
-- 4. ORGANIZATION MEMBERSHIPS
-- ============================================================

create table if not exists public.organization_members (
    organization_id uuid not null
        references public.organizations(id)
        on delete cascade,

    user_id uuid not null
        references auth.users(id)
        on delete cascade,

    role text not null default 'member'
        check (
            role in ('owner', 'admin', 'member', 'viewer')
        ),

    created_by uuid
        references auth.users(id),

    created_at timestamptz not null default now(),

    primary key (organization_id, user_id)
);

create index if not exists idx_organization_members_user
    on public.organization_members(user_id, organization_id);


-- ============================================================
-- 5. WORKSPACES
-- ============================================================

create table if not exists public.workspaces (
    id uuid primary key default gen_random_uuid(),

    organization_id uuid not null
        references public.organizations(id)
        on delete cascade,

    name text not null
        check (char_length(trim(name)) between 2 and 120),

    code text
        check (
            code is null
            or char_length(trim(code)) between 1 and 40
        ),

    is_active boolean not null default true,

    created_by uuid not null
        references auth.users(id),

    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),

    unique (organization_id, name)
);

create index if not exists idx_workspaces_organization
    on public.workspaces(organization_id);


-- ============================================================
-- 6. UPDATED_AT TRIGGER
-- ============================================================

create or replace function private.set_updated_at()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    new.updated_at = now();
    return new;
end;
$$;

revoke all on function private.set_updated_at() from public;
revoke all on function private.set_updated_at() from anon;
revoke all on function private.set_updated_at() from authenticated;


drop trigger if exists profiles_set_updated_at
    on public.profiles;

create trigger profiles_set_updated_at
before update on public.profiles
for each row
execute function private.set_updated_at();


drop trigger if exists organizations_set_updated_at
    on public.organizations;

create trigger organizations_set_updated_at
before update on public.organizations
for each row
execute function private.set_updated_at();


drop trigger if exists workspaces_set_updated_at
    on public.workspaces;

create trigger workspaces_set_updated_at
before update on public.workspaces
for each row
execute function private.set_updated_at();


-- ============================================================
-- 7. PROFILE CREATION AFTER AUTH SIGNUP
-- ============================================================

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    insert into public.profiles (
        id,
        display_name
    )
    values (
        new.id,
        nullif(
            trim(
                coalesce(
                    new.raw_user_meta_data ->> 'full_name',
                    new.raw_user_meta_data ->> 'name',
                    ''
                )
            ),
            ''
        )
    )
    on conflict (id) do nothing;

    return new;
end;
$$;

revoke all on function private.handle_new_user() from public;
revoke all on function private.handle_new_user() from anon;
revoke all on function private.handle_new_user() from authenticated;


drop trigger if exists on_auth_user_created
    on auth.users;

create trigger on_auth_user_created
after insert on auth.users
for each row
execute function private.handle_new_user();


-- ============================================================
-- 8. AUTHORIZATION HELPERS
-- ============================================================

create or replace function private.is_org_member(
    target_organization_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select exists (
        select 1
        from public.organization_members m
        where m.organization_id = target_organization_id
          and m.user_id = (select auth.uid())
    );
$$;


create or replace function private.is_org_admin(
    target_organization_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select exists (
        select 1
        from public.organization_members m
        where m.organization_id = target_organization_id
          and m.user_id = (select auth.uid())
          and m.role in ('owner', 'admin')
    );
$$;


create or replace function private.can_access_workspace(
    target_workspace_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select exists (
        select 1
        from public.workspaces w
        join public.organization_members m
          on m.organization_id = w.organization_id
        where w.id = target_workspace_id
          and m.user_id = (select auth.uid())
    );
$$;


revoke all on function private.is_org_member(uuid) from public;
revoke all on function private.is_org_admin(uuid) from public;
revoke all on function private.can_access_workspace(uuid) from public;

revoke all on function private.is_org_member(uuid) from anon;
revoke all on function private.is_org_admin(uuid) from anon;
revoke all on function private.can_access_workspace(uuid) from anon;

grant execute on function private.is_org_member(uuid)
    to authenticated;

grant execute on function private.is_org_admin(uuid)
    to authenticated;

grant execute on function private.can_access_workspace(uuid)
    to authenticated;


-- ============================================================
-- 9. ENABLE ROW LEVEL SECURITY
-- ============================================================

alter table public.profiles
    enable row level security;

alter table public.organizations
    enable row level security;

alter table public.organization_members
    enable row level security;

alter table public.workspaces
    enable row level security;


-- ============================================================
-- 10. REMOVE DEFAULT CLIENT PRIVILEGES
-- ============================================================

revoke all on public.profiles
    from anon, authenticated;

revoke all on public.organizations
    from anon, authenticated;

revoke all on public.organization_members
    from anon, authenticated;

revoke all on public.workspaces
    from anon, authenticated;


-- ============================================================
-- 11. EXPLICIT LEAST-PRIVILEGE GRANTS
-- ============================================================

grant select on public.profiles
    to authenticated;

grant update (display_name, avatar_path)
    on public.profiles
    to authenticated;

grant select on public.organizations
    to authenticated;

grant select on public.organization_members
    to authenticated;

grant select on public.workspaces
    to authenticated;


-- ============================================================
-- 12. PROFILE POLICIES
-- ============================================================

drop policy if exists profiles_select_own
    on public.profiles;

create policy profiles_select_own
on public.profiles
for select
to authenticated
using (
    (select auth.uid()) = id
);


drop policy if exists profiles_update_own
    on public.profiles;

create policy profiles_update_own
on public.profiles
for update
to authenticated
using (
    (select auth.uid()) = id
)
with check (
    (select auth.uid()) = id
);


-- ============================================================
-- 13. ORGANIZATION POLICIES
-- ============================================================

drop policy if exists organizations_select_member
    on public.organizations;

create policy organizations_select_member
on public.organizations
for select
to authenticated
using (
    (select private.is_org_member(id))
);


-- ============================================================
-- 14. ORGANIZATION MEMBERSHIP POLICIES
-- ============================================================

drop policy if exists organization_members_select
    on public.organization_members;

create policy organization_members_select
on public.organization_members
for select
to authenticated
using (
    user_id = (select auth.uid())
    or
    (select private.is_org_admin(organization_id))
);


-- ============================================================
-- 15. WORKSPACE POLICIES
-- ============================================================

drop policy if exists workspaces_select_member
    on public.workspaces;

create policy workspaces_select_member
on public.workspaces
for select
to authenticated
using (
    (select private.is_org_member(organization_id))
);


-- ============================================================
-- 16. SECURITY ASSERTIONS
-- ============================================================

do $$
declare
    insecure_table text;
begin

    select c.relname
    into insecure_table
    from pg_class c
    join pg_namespace n
      on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname in (
          'profiles',
          'organizations',
          'organization_members',
          'workspaces'
      )
      and c.relrowsecurity = false
    limit 1;

    if insecure_table is not null then
        raise exception
            'RLS SECURITY ASSERTION FAILED: %',
            insecure_table;
    end if;


    if has_table_privilege(
        'anon',
        'public.profiles',
        'SELECT'
    ) then
        raise exception
            'ANON ACCESS ASSERTION FAILED: profiles';
    end if;


    if has_table_privilege(
        'anon',
        'public.organizations',
        'SELECT'
    ) then
        raise exception
            'ANON ACCESS ASSERTION FAILED: organizations';
    end if;


    if has_table_privilege(
        'anon',
        'public.organization_members',
        'SELECT'
    ) then
        raise exception
            'ANON ACCESS ASSERTION FAILED: organization_members';
    end if;


    if has_table_privilege(
        'anon',
        'public.workspaces',
        'SELECT'
    ) then
        raise exception
            'ANON ACCESS ASSERTION FAILED: workspaces';
    end if;

end;
$$;


commit;


-- ============================================================
-- 17. VERIFICATION OUTPUT
-- ============================================================

select
    c.relname as table_name,
    c.relrowsecurity as rls_enabled
from pg_class c
join pg_namespace n
  on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in (
      'profiles',
      'organizations',
      'organization_members',
      'workspaces'
  )
order by c.relname;
