-- ============================================================
-- ShiftBridge Web
-- Phase 1J-A - Workspace Configuration Foundation
--
-- Security model:
-- - settings belong to one workspace
-- - workspace members may read settings
-- - only owner/admin may update settings
-- - browser INSERT is blocked
-- - browser DELETE is blocked
-- - settings rows are created automatically with workspaces
-- - existing workspaces are backfilled
-- ============================================================

-- ============================================================
-- 1. OWNER / ADMIN WORKSPACE HELPER
-- ============================================================

create or replace function private.can_admin_workspace(
    target_workspace_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, private
as $$
    select exists (
        select 1
        from public.workspaces w
        join public.organization_members m
          on m.organization_id = w.organization_id
        where w.id = target_workspace_id
          and w.is_active = true
          and m.user_id = (select auth.uid())
          and m.role in ('owner', 'admin')
    );
$$;

revoke all on function private.can_admin_workspace(uuid)
    from public, anon, authenticated;

grant execute on function private.can_admin_workspace(uuid)
    to authenticated;

-- ============================================================
-- 2. WORKSPACE SETTINGS
-- ============================================================

create table if not exists public.workspace_settings (
    workspace_id uuid primary key
        references public.workspaces(id)
        on delete cascade,

    timezone text not null default 'UTC',

    day_shift_label text not null default 'Day Shift',
    day_shift_start time without time zone not null
        default '06:00'::time,

    night_shift_label text not null default 'Night Shift',
    night_shift_start time without time zone not null
        default '18:00'::time,

    report_default_period_days integer not null default 7,

    created_by uuid
        references auth.users(id)
        on delete set null,

    updated_by uuid
        references auth.users(id)
        on delete set null,

    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),

    constraint workspace_settings_timezone_length
        check (
            char_length(btrim(timezone)) between 1 and 100
        ),

    constraint workspace_settings_day_label_length
        check (
            char_length(btrim(day_shift_label)) between 1 and 80
        ),

    constraint workspace_settings_night_label_length
        check (
            char_length(btrim(night_shift_label)) between 1 and 80
        ),

    constraint workspace_settings_shift_labels_distinct
        check (
            lower(btrim(day_shift_label))
            <>
            lower(btrim(night_shift_label))
        ),

    constraint workspace_settings_shift_times_distinct
        check (
            day_shift_start <> night_shift_start
        ),

    constraint workspace_settings_report_period
        check (
            report_default_period_days between 1 and 365
        )
);

-- ============================================================
-- 3. AUDIT INTEGRITY
-- ============================================================

create or replace function private.manage_workspace_settings_audit()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
declare
    current_user_id uuid := (select auth.uid());
begin
    if tg_op = 'INSERT' then
        new.created_by := coalesce(
            new.created_by,
            current_user_id
        );

        new.updated_by := coalesce(
            new.updated_by,
            current_user_id
        );

        new.created_at := coalesce(
            new.created_at,
            now()
        );

        new.updated_at := coalesce(
            new.updated_at,
            now()
        );

        return new;
    end if;

    if new.workspace_id is distinct from old.workspace_id then
        raise exception
            'workspace_id is immutable for workspace settings';
    end if;

    new.workspace_id := old.workspace_id;
    new.created_by := old.created_by;
    new.created_at := old.created_at;

    new.updated_by := current_user_id;
    new.updated_at := now();

    return new;
end;
$$;

revoke all on function private.manage_workspace_settings_audit()
    from public, anon, authenticated;

drop trigger if exists workspace_settings_manage_audit
    on public.workspace_settings;

create trigger workspace_settings_manage_audit
before insert or update
on public.workspace_settings
for each row
execute function private.manage_workspace_settings_audit();

-- ============================================================
-- 4. AUTOMATIC SETTINGS CREATION FOR NEW WORKSPACES
-- ============================================================

create or replace function private.initialize_workspace_settings()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
begin
    insert into public.workspace_settings (
        workspace_id
    )
    values (
        new.id
    )
    on conflict (workspace_id) do nothing;

    return new;
end;
$$;

revoke all on function private.initialize_workspace_settings()
    from public, anon, authenticated;

drop trigger if exists workspace_initialize_settings
    on public.workspaces;

create trigger workspace_initialize_settings
after insert
on public.workspaces
for each row
execute function private.initialize_workspace_settings();

-- Existing workspaces receive defaults once.
insert into public.workspace_settings (
    workspace_id
)
select
    w.id
from public.workspaces w
on conflict (workspace_id) do nothing;

-- ============================================================
-- 5. RLS + TABLE PRIVILEGES
-- ============================================================

alter table public.workspace_settings
    enable row level security;

revoke all on public.workspace_settings
    from anon, authenticated;

grant select, update on public.workspace_settings
    to authenticated;

drop policy if exists workspace_settings_select_member
    on public.workspace_settings;

create policy workspace_settings_select_member
on public.workspace_settings
for select
to authenticated
using (
    private.can_read_workspace(workspace_id)
);

drop policy if exists workspace_settings_update_admin
    on public.workspace_settings;

create policy workspace_settings_update_admin
on public.workspace_settings
for update
to authenticated
using (
    private.can_admin_workspace(workspace_id)
)
with check (
    private.can_admin_workspace(workspace_id)
);

-- ============================================================
-- 6. SECURITY ASSERTIONS
-- ============================================================

do $$
declare
    settings_rls boolean;
    settings_audit_trigger_count integer;
    workspace_init_trigger_count integer;
begin
    select c.relrowsecurity
    into settings_rls
    from pg_class c
    join pg_namespace n
      on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname = 'workspace_settings';

    if settings_rls is not true then
        raise exception
            'WORKSPACE SETTINGS RLS ASSERTION FAILED';
    end if;

    select count(*)
    into settings_audit_trigger_count
    from pg_trigger t
    join pg_class c
      on c.oid = t.tgrelid
    join pg_namespace n
      on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname = 'workspace_settings'
      and t.tgname = 'workspace_settings_manage_audit'
      and not t.tgisinternal;

    if settings_audit_trigger_count <> 1 then
        raise exception
            'WORKSPACE SETTINGS AUDIT TRIGGER ASSERTION FAILED';
    end if;

    select count(*)
    into workspace_init_trigger_count
    from pg_trigger t
    join pg_class c
      on c.oid = t.tgrelid
    join pg_namespace n
      on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname = 'workspaces'
      and t.tgname = 'workspace_initialize_settings'
      and not t.tgisinternal;

    if workspace_init_trigger_count <> 1 then
        raise exception
            'WORKSPACE SETTINGS INITIALIZER ASSERTION FAILED';
    end if;

    if not has_table_privilege(
        'authenticated',
        'public.workspace_settings',
        'SELECT'
    ) then
        raise exception
            'AUTH SELECT ASSERTION FAILED: workspace_settings';
    end if;

    if not has_table_privilege(
        'authenticated',
        'public.workspace_settings',
        'UPDATE'
    ) then
        raise exception
            'AUTH UPDATE ASSERTION FAILED: workspace_settings';
    end if;

    if has_table_privilege(
        'authenticated',
        'public.workspace_settings',
        'INSERT'
    ) then
        raise exception
            'AUTH INSERT MUST REMAIN BLOCKED: workspace_settings';
    end if;

    if has_table_privilege(
        'authenticated',
        'public.workspace_settings',
        'DELETE'
    ) then
        raise exception
            'HARD DELETE MUST REMAIN BLOCKED: workspace_settings';
    end if;

    if has_table_privilege(
        'anon',
        'public.workspace_settings',
        'SELECT'
    ) then
        raise exception
            'ANON SELECT MUST REMAIN BLOCKED: workspace_settings';
    end if;

    if not has_function_privilege(
        'authenticated',
        'private.can_admin_workspace(uuid)',
        'EXECUTE'
    ) then
        raise exception
            'ADMIN WORKSPACE HELPER NOT AVAILABLE';
    end if;

    if has_function_privilege(
        'anon',
        'private.can_admin_workspace(uuid)',
        'EXECUTE'
    ) then
        raise exception
            'ANON ADMIN HELPER EXECUTE MUST REMAIN BLOCKED';
    end if;

    if not has_function_privilege(
        'authenticated',
        'private.can_read_workspace(uuid)',
        'EXECUTE'
    ) then
        raise exception
            'READ WORKSPACE HELPER REGRESSION';
    end if;

    if not has_function_privilege(
        'authenticated',
        'private.can_write_workspace(uuid)',
        'EXECUTE'
    ) then
        raise exception
            'WRITE WORKSPACE HELPER REGRESSION';
    end if;

    if has_table_privilege(
        'authenticated',
        'public.organization_members',
        'INSERT'
    ) then
        raise exception
            'TENANT INSERT REGRESSION: organization_members';
    end if;

    if has_table_privilege(
        'authenticated',
        'public.workspaces',
        'INSERT'
    ) then
        raise exception
            'TENANT INSERT REGRESSION: workspaces';
    end if;
end;
$$;

-- ============================================================
-- 7. VERIFICATION RESULT
-- ============================================================

select
    (
        select c.relrowsecurity
        from pg_class c
        join pg_namespace n
          on n.oid = c.relnamespace
        where n.nspname = 'public'
          and c.relname = 'workspace_settings'
    ) as workspace_settings_rls,

    has_table_privilege(
        'authenticated',
        'public.workspace_settings',
        'SELECT'
    ) as authenticated_select,

    has_table_privilege(
        'authenticated',
        'public.workspace_settings',
        'UPDATE'
    ) as authenticated_update,

    not has_table_privilege(
        'authenticated',
        'public.workspace_settings',
        'INSERT'
    ) as authenticated_insert_blocked,

    not has_table_privilege(
        'authenticated',
        'public.workspace_settings',
        'DELETE'
    ) as hard_delete_blocked,

    not has_table_privilege(
        'anon',
        'public.workspace_settings',
        'SELECT'
    ) as anon_select_blocked,

    has_function_privilege(
        'authenticated',
        'private.can_admin_workspace(uuid)',
        'EXECUTE'
    ) as admin_helper_ready,

    not has_function_privilege(
        'anon',
        'private.can_admin_workspace(uuid)',
        'EXECUTE'
    ) as anon_admin_helper_blocked,

    has_function_privilege(
        'authenticated',
        'private.can_read_workspace(uuid)',
        'EXECUTE'
    ) as read_helper_ready,

    has_function_privilege(
        'authenticated',
        'private.can_write_workspace(uuid)',
        'EXECUTE'
    ) as write_helper_ready,

    (
        select count(*)
        from public.workspace_settings
    ) as settings_rows;
