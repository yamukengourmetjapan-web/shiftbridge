begin;

-- ============================================================
-- SHIFTBRIDGE WEB
-- PHASE 1E-A - HANDOVER DATA FOUNDATION
--
-- Security model:
-- - handovers belong to exactly one workspace
-- - read requires RLS-visible workspace access
-- - write requires owner/admin/member membership
-- - viewer is read-only
-- - hard DELETE stays blocked
-- - Remove in UI uses archived_at soft archive
-- ============================================================

-- ============================================================
-- 1. WORKSPACE WRITE AUTHORIZATION HELPER
-- ============================================================

create or replace function private.can_write_workspace(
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
          and w.is_active = true
          and m.user_id = (select auth.uid())
          and m.role in ('owner', 'admin', 'member')
    );
$$;

revoke all on function private.can_write_workspace(uuid)
    from public, anon;

grant execute on function private.can_write_workspace(uuid)
    to authenticated;


-- ============================================================
-- 2. HANDOVERS
-- ============================================================

create table if not exists public.handovers (
    id uuid primary key default gen_random_uuid(),

    workspace_id uuid not null
        references public.workspaces(id)
        on delete restrict,

    handover_date date not null default current_date,

    shift_label text not null
        check (
            char_length(trim(shift_label)) between 1 and 40
        ),

    title text not null
        check (
            char_length(trim(title)) between 2 and 160
        ),

    summary text
        check (
            summary is null
            or char_length(summary) <= 8000
        ),

    status text not null default 'open'
        check (
            status in ('open', 'completed')
        ),

    is_critical boolean not null default false,

    created_by uuid not null
        references auth.users(id),

    updated_by uuid not null
        references auth.users(id),

    completed_by uuid
        references auth.users(id),

    archived_by uuid
        references auth.users(id),

    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    completed_at timestamptz,
    archived_at timestamptz,

    check (
        (status = 'completed' and completed_at is not null)
        or
        (status = 'open')
    )
);

create index if not exists idx_handovers_workspace_date
    on public.handovers(
        workspace_id,
        handover_date desc,
        created_at desc
    );

create index if not exists idx_handovers_workspace_active
    on public.handovers(
        workspace_id,
        status,
        is_critical
    )
    where archived_at is null;


-- ============================================================
-- 3. HANDOVER AUDIT / IMMUTABILITY TRIGGER
-- ============================================================

create or replace function private.manage_handover_audit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    current_user_id uuid;
begin
    current_user_id := (select auth.uid());

    if current_user_id is null then
        raise exception 'Authenticated user required';
    end if;

    if tg_op = 'INSERT' then
        new.created_by := current_user_id;
        new.updated_by := current_user_id;

        if new.status = 'completed' then
            new.completed_at := coalesce(new.completed_at, now());
            new.completed_by := current_user_id;
        else
            new.completed_at := null;
            new.completed_by := null;
        end if;

        if new.archived_at is not null then
            new.archived_by := current_user_id;
        else
            new.archived_by := null;
        end if;

        return new;
    end if;

    if new.workspace_id is distinct from old.workspace_id then
        raise exception 'workspace_id is immutable';
    end if;

    if new.created_by is distinct from old.created_by then
        raise exception 'created_by is immutable';
    end if;

    new.updated_by := current_user_id;
    new.updated_at := now();

    if new.status = 'completed' and old.status <> 'completed' then
        new.completed_at := now();
        new.completed_by := current_user_id;
    elsif new.status = 'open' and old.status <> 'open' then
        new.completed_at := null;
        new.completed_by := null;
    end if;

    if new.archived_at is not null and old.archived_at is null then
        new.archived_at := now();
        new.archived_by := current_user_id;
    elsif new.archived_at is null and old.archived_at is not null then
        new.archived_by := null;
    end if;

    return new;
end;
$$;

revoke all on function private.manage_handover_audit()
    from public, anon, authenticated;

drop trigger if exists handovers_manage_audit
    on public.handovers;

create trigger handovers_manage_audit
before insert or update on public.handovers
for each row
execute function private.manage_handover_audit();


-- ============================================================
-- 4. RLS
-- ============================================================

alter table public.handovers
    enable row level security;

revoke all on public.handovers
    from anon, authenticated;

grant select, insert, update
    on public.handovers
    to authenticated;


drop policy if exists handovers_select_workspace_member
    on public.handovers;

create policy handovers_select_workspace_member
on public.handovers
for select
to authenticated
using (
    private.can_access_workspace(workspace_id)
);


drop policy if exists handovers_insert_workspace_writer
    on public.handovers;

create policy handovers_insert_workspace_writer
on public.handovers
for insert
to authenticated
with check (
    private.can_write_workspace(workspace_id)
    and created_by = (select auth.uid())
    and updated_by = (select auth.uid())
);


drop policy if exists handovers_update_workspace_writer
    on public.handovers;

create policy handovers_update_workspace_writer
on public.handovers
for update
to authenticated
using (
    private.can_write_workspace(workspace_id)
)
with check (
    private.can_write_workspace(workspace_id)
);


-- ============================================================
-- 5. SECURITY ASSERTIONS
-- ============================================================

do $$
begin
    if has_table_privilege(
        'anon',
        'public.handovers',
        'SELECT'
    ) then
        raise exception 'ANON SELECT ASSERTION FAILED: handovers';
    end if;

    if has_table_privilege(
        'anon',
        'public.handovers',
        'INSERT'
    ) then
        raise exception 'ANON INSERT ASSERTION FAILED: handovers';
    end if;

    if has_table_privilege(
        'authenticated',
        'public.handovers',
        'DELETE'
    ) then
        raise exception 'HARD DELETE ASSERTION FAILED: handovers';
    end if;

    if not has_table_privilege(
        'authenticated',
        'public.handovers',
        'SELECT'
    ) then
        raise exception 'AUTH SELECT ASSERTION FAILED: handovers';
    end if;

    if not has_table_privilege(
        'authenticated',
        'public.handovers',
        'INSERT'
    ) then
        raise exception 'AUTH INSERT ASSERTION FAILED: handovers';
    end if;

    if not has_table_privilege(
        'authenticated',
        'public.handovers',
        'UPDATE'
    ) then
        raise exception 'AUTH UPDATE ASSERTION FAILED: handovers';
    end if;

    if has_table_privilege(
        'authenticated',
        'public.organizations',
        'INSERT'
    ) then
        raise exception 'TENANT INSERT REGRESSION: organizations';
    end if;

    if has_table_privilege(
        'authenticated',
        'public.organization_members',
        'INSERT'
    ) then
        raise exception 'TENANT INSERT REGRESSION: organization_members';
    end if;

    if has_table_privilege(
        'authenticated',
        'public.workspaces',
        'INSERT'
    ) then
        raise exception 'TENANT INSERT REGRESSION: workspaces';
    end if;
end;
$$;

commit;


-- ============================================================
-- 6. VERIFICATION OUTPUT
-- ============================================================

select
    (
        select c.relrowsecurity
        from pg_class c
        join pg_namespace n
          on n.oid = c.relnamespace
        where n.nspname = 'public'
          and c.relname = 'handovers'
    ) as handovers_rls,
    has_table_privilege(
        'authenticated',
        'public.handovers',
        'SELECT'
    ) as auth_select,
    has_table_privilege(
        'authenticated',
        'public.handovers',
        'INSERT'
    ) as auth_insert,
    has_table_privilege(
        'authenticated',
        'public.handovers',
        'UPDATE'
    ) as auth_update,
    not has_table_privilege(
        'authenticated',
        'public.handovers',
        'DELETE'
    ) as hard_delete_blocked,
    not has_table_privilege(
        'anon',
        'public.handovers',
        'SELECT'
    ) as anon_blocked,
    has_function_privilege(
        'authenticated',
        'private.can_write_workspace(uuid)',
        'EXECUTE'
    ) as auth_write_helper,
    not has_function_privilege(
        'anon',
        'private.can_write_workspace(uuid)',
        'EXECUTE'
    ) as anon_write_helper_blocked,
    not has_table_privilege(
        'authenticated',
        'public.organizations',
        'INSERT'
    ) as tenant_org_insert_still_blocked,
    not has_table_privilege(
        'authenticated',
        'public.workspaces',
        'INSERT'
    ) as tenant_workspace_insert_still_blocked;
