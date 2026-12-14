begin;

-- ============================================================
-- SHIFTBRIDGE WEB
-- PHASE 1E-C-A
-- RICH HANDOVER + DEPENDENT ACTION DATABASE FOUNDATION
--
-- Goals:
-- - enrich operational handover structure
-- - introduce workspace-bound outstanding actions
-- - preserve source handover traceability
-- - database-controlled action audit fields
-- - viewer remains read-only through workspace policy
-- - hard DELETE remains blocked
-- ============================================================


-- ============================================================
-- 1. ENRICH HANDOVER STRUCTURE
-- ============================================================

alter table public.handovers
    add column if not exists operational_area text;

alter table public.handovers
    add column if not exists shift_pic text;

alter table public.handovers
    add column if not exists operational_condition text
        not null default 'normal';

alter table public.handovers
    add column if not exists next_shift_focus text;


alter table public.handovers
    drop constraint if exists handovers_operational_area_length;

alter table public.handovers
    add constraint handovers_operational_area_length
    check (
        operational_area is null
        or char_length(operational_area) <= 160
    );


alter table public.handovers
    drop constraint if exists handovers_shift_pic_length;

alter table public.handovers
    add constraint handovers_shift_pic_length
    check (
        shift_pic is null
        or char_length(shift_pic) <= 160
    );


alter table public.handovers
    drop constraint if exists handovers_operational_condition_check;

alter table public.handovers
    add constraint handovers_operational_condition_check
    check (
        operational_condition in (
            'normal',
            'attention',
            'restricted',
            'stopped'
        )
    );


alter table public.handovers
    drop constraint if exists handovers_next_shift_focus_length;

alter table public.handovers
    add constraint handovers_next_shift_focus_length
    check (
        next_shift_focus is null
        or char_length(next_shift_focus) <= 4000
    );


-- ============================================================
-- 2. EXTEND EXISTING HANDOVER AUDIT INTEGRITY
--
-- New operational fields become part of protected content.
-- Completed handovers therefore still require Reopen before
-- those fields may be edited.
-- ============================================================

create or replace function private.manage_handover_audit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    current_user_id uuid;
    content_changed boolean;
begin
    current_user_id := (select auth.uid());

    if current_user_id is null then
        raise exception 'Authenticated user required';
    end if;

    if tg_op = 'INSERT' then
        if new.status <> 'open' then
            raise exception 'New handovers must start open';
        end if;

        if new.archived_at is not null
           or new.archived_by is not null then
            raise exception 'New handovers cannot start archived';
        end if;

        new.created_by := current_user_id;
        new.updated_by := current_user_id;
        new.created_at := coalesce(new.created_at, now());
        new.updated_at := now();

        new.completed_at := null;
        new.completed_by := null;
        new.archived_at := null;
        new.archived_by := null;

        return new;
    end if;

    -- Archived handovers remain immutable forever.
    if old.archived_at is not null then
        raise exception 'Archived handovers are immutable';
    end if;

    if new.workspace_id is distinct from old.workspace_id then
        raise exception 'workspace_id is immutable';
    end if;

    if new.created_by is distinct from old.created_by then
        raise exception 'created_by is immutable';
    end if;

    if new.created_at is distinct from old.created_at then
        raise exception 'created_at is immutable';
    end if;

    content_changed :=
        new.handover_date is distinct from old.handover_date
        or new.shift_label is distinct from old.shift_label
        or new.title is distinct from old.title
        or new.summary is distinct from old.summary
        or new.is_critical is distinct from old.is_critical
        or new.operational_area is distinct from old.operational_area
        or new.shift_pic is distinct from old.shift_pic
        or new.operational_condition is distinct from old.operational_condition
        or new.next_shift_focus is distinct from old.next_shift_focus;

    -- Completed content remains locked until Reopen.
    if old.status = 'completed'
       and new.status = 'completed'
       and content_changed then
        raise exception 'Completed handover content is locked; reopen first';
    end if;

    -- Database controls audit identity/timestamps.
    new.created_by := old.created_by;
    new.created_at := old.created_at;
    new.updated_by := current_user_id;
    new.updated_at := now();

    -- Completion workflow.
    if old.status = 'open' and new.status = 'completed' then
        new.completed_at := now();
        new.completed_by := current_user_id;

    elsif old.status = 'completed' and new.status = 'open' then
        new.completed_at := null;
        new.completed_by := null;

    elsif new.status = 'completed' then
        new.completed_at := old.completed_at;
        new.completed_by := old.completed_by;

    else
        new.completed_at := null;
        new.completed_by := null;
    end if;

    -- Soft archive transition.
    if new.archived_at is not null then
        new.archived_at := now();
        new.archived_by := current_user_id;
    else
        new.archived_at := null;
        new.archived_by := null;
    end if;

    return new;
end;
$$;

revoke all on function private.manage_handover_audit()
    from public, anon, authenticated;


-- ============================================================
-- 3. OUTSTANDING ACTION TABLE
-- ============================================================

create table if not exists public.handover_actions (
    id uuid primary key default gen_random_uuid(),

    workspace_id uuid not null
        references public.workspaces(id)
        on update restrict
        on delete restrict,

    handover_id uuid not null
        references public.handovers(id)
        on update restrict
        on delete restrict,

    title text not null,
    details text,

    owner_name text,

    priority text not null default 'normal',
    due_date date,

    status text not null default 'open',
    is_critical boolean not null default false,

    created_by uuid not null,
    updated_by uuid not null,
    completed_by uuid,
    archived_by uuid,

    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    completed_at timestamptz,
    archived_at timestamptz,

    constraint handover_actions_title_length
        check (
            char_length(trim(title)) between 2 and 200
        ),

    constraint handover_actions_details_length
        check (
            details is null
            or char_length(details) <= 8000
        ),

    constraint handover_actions_owner_name_length
        check (
            owner_name is null
            or char_length(owner_name) <= 160
        ),

    constraint handover_actions_priority_check
        check (
            priority in (
                'low',
                'normal',
                'high',
                'urgent'
            )
        ),

    constraint handover_actions_status_check
        check (
            status in (
                'open',
                'done'
            )
        )
);


create index if not exists handover_actions_workspace_active_idx
    on public.handover_actions (
        workspace_id,
        archived_at,
        status,
        created_at desc
    );


create index if not exists handover_actions_handover_idx
    on public.handover_actions (
        handover_id,
        archived_at
    );


create index if not exists handover_actions_due_date_idx
    on public.handover_actions (
        workspace_id,
        due_date
    )
    where archived_at is null
      and status = 'open';


-- ============================================================
-- 4. ACTION AUDIT + TRACEABILITY TRIGGER
-- ============================================================

create or replace function private.manage_handover_action_audit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    current_user_id uuid;
    source_workspace_id uuid;
    source_archived_at timestamptz;
    content_changed boolean;
begin
    current_user_id := (select auth.uid());

    if current_user_id is null then
        raise exception 'Authenticated user required';
    end if;


    if tg_op = 'INSERT' then

        select
            h.workspace_id,
            h.archived_at
        into
            source_workspace_id,
            source_archived_at
        from public.handovers h
        where h.id = new.handover_id;

        if source_workspace_id is null then
            raise exception 'Source handover not found';
        end if;

        if source_workspace_id <> new.workspace_id then
            raise exception 'Action workspace must match source handover workspace';
        end if;

        if source_archived_at is not null then
            raise exception 'Cannot create action from archived handover';
        end if;

        if new.status <> 'open' then
            raise exception 'New actions must start open';
        end if;

        if new.archived_at is not null
           or new.archived_by is not null then
            raise exception 'New actions cannot start archived';
        end if;

        new.created_by := current_user_id;
        new.updated_by := current_user_id;

        new.created_at := coalesce(new.created_at, now());
        new.updated_at := now();

        new.completed_at := null;
        new.completed_by := null;

        new.archived_at := null;
        new.archived_by := null;

        return new;
    end if;


    -- Archived action rows are immutable forever.
    if old.archived_at is not null then
        raise exception 'Archived actions are immutable';
    end if;


    if new.workspace_id is distinct from old.workspace_id then
        raise exception 'workspace_id is immutable';
    end if;


    if new.handover_id is distinct from old.handover_id then
        raise exception 'handover_id is immutable';
    end if;


    if new.created_by is distinct from old.created_by then
        raise exception 'created_by is immutable';
    end if;


    if new.created_at is distinct from old.created_at then
        raise exception 'created_at is immutable';
    end if;


    content_changed :=
        new.title is distinct from old.title
        or new.details is distinct from old.details
        or new.owner_name is distinct from old.owner_name
        or new.priority is distinct from old.priority
        or new.due_date is distinct from old.due_date
        or new.is_critical is distinct from old.is_critical;


    -- Done actions require Reopen before content editing.
    if old.status = 'done'
       and new.status = 'done'
       and content_changed then
        raise exception 'Completed action content is locked; reopen first';
    end if;


    new.created_by := old.created_by;
    new.created_at := old.created_at;

    new.updated_by := current_user_id;
    new.updated_at := now();


    -- Completion workflow.
    if old.status = 'open' and new.status = 'done' then
        new.completed_at := now();
        new.completed_by := current_user_id;

    elsif old.status = 'done' and new.status = 'open' then
        new.completed_at := null;
        new.completed_by := null;

    elsif new.status = 'done' then
        new.completed_at := old.completed_at;
        new.completed_by := old.completed_by;

    else
        new.completed_at := null;
        new.completed_by := null;
    end if;


    -- Soft archive workflow.
    if new.archived_at is not null then
        new.archived_at := now();
        new.archived_by := current_user_id;
    else
        new.archived_at := null;
        new.archived_by := null;
    end if;


    return new;
end;
$$;


revoke all on function private.manage_handover_action_audit()
    from public, anon, authenticated;


drop trigger if exists handover_actions_manage_audit
    on public.handover_actions;


create trigger handover_actions_manage_audit
before insert or update
on public.handover_actions
for each row
execute function private.manage_handover_action_audit();


-- ============================================================
-- 5. RLS
-- ============================================================

alter table public.handover_actions
    enable row level security;


drop policy if exists handover_actions_select_workspace_member
    on public.handover_actions;


create policy handover_actions_select_workspace_member
on public.handover_actions
for select
to authenticated
using (
    exists (
        select 1
        from public.workspaces w
        where w.id = handover_actions.workspace_id
    )
);


drop policy if exists handover_actions_insert_workspace_writer
    on public.handover_actions;


create policy handover_actions_insert_workspace_writer
on public.handover_actions
for insert
to authenticated
with check (
    private.can_write_workspace(workspace_id)
    and created_by = (select auth.uid())
    and updated_by = (select auth.uid())
    and status = 'open'
    and completed_at is null
    and completed_by is null
    and archived_at is null
    and archived_by is null
);


drop policy if exists handover_actions_update_workspace_writer
    on public.handover_actions;


create policy handover_actions_update_workspace_writer
on public.handover_actions
for update
to authenticated
using (
    private.can_write_workspace(workspace_id)
)
with check (
    private.can_write_workspace(workspace_id)
);


-- ============================================================
-- 6. TABLE PRIVILEGES
-- ============================================================

revoke all on public.handover_actions
    from public, anon;

revoke delete on public.handover_actions
    from authenticated;

grant select, insert, update
    on public.handover_actions
    to authenticated;


-- ============================================================
-- 7. SECURITY ASSERTIONS
-- ============================================================

do $$
declare
    action_trigger_count integer;
    handover_trigger_count integer;
    actions_rls boolean;
begin

    select count(*)
    into action_trigger_count
    from pg_trigger t
    join pg_class c
      on c.oid = t.tgrelid
    join pg_namespace n
      on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname = 'handover_actions'
      and t.tgname = 'handover_actions_manage_audit'
      and not t.tgisinternal;


    if action_trigger_count <> 1 then
        raise exception 'ACTION AUDIT TRIGGER ASSERTION FAILED';
    end if;


    select count(*)
    into handover_trigger_count
    from pg_trigger t
    join pg_class c
      on c.oid = t.tgrelid
    join pg_namespace n
      on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname = 'handovers'
      and t.tgname = 'handovers_manage_audit'
      and not t.tgisinternal;


    if handover_trigger_count <> 1 then
        raise exception 'HANDOVER AUDIT TRIGGER REGRESSION';
    end if;


    select c.relrowsecurity
    into actions_rls
    from pg_class c
    join pg_namespace n
      on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname = 'handover_actions';


    if actions_rls is not true then
        raise exception 'HANDOVER ACTION RLS ASSERTION FAILED';
    end if;


    if has_table_privilege(
        'authenticated',
        'public.handover_actions',
        'DELETE'
    ) then
        raise exception 'HARD DELETE REGRESSION: handover_actions';
    end if;


    if has_table_privilege(
        'anon',
        'public.handover_actions',
        'SELECT'
    ) then
        raise exception 'ANON ACCESS REGRESSION: handover_actions';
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
        'public.workspaces',
        'INSERT'
    ) then
        raise exception 'TENANT INSERT REGRESSION: workspaces';
    end if;

end;
$$;


commit;


-- ============================================================
-- 8. VERIFICATION OUTPUT
-- ============================================================

select

    (
        select count(*) = 1
        from pg_trigger t
        join pg_class c
          on c.oid = t.tgrelid
        join pg_namespace n
          on n.oid = c.relnamespace
        where n.nspname = 'public'
          and c.relname = 'handover_actions'
          and t.tgname = 'handover_actions_manage_audit'
          and not t.tgisinternal
    ) as action_audit_trigger_active,

    (
        select count(*) = 1
        from pg_trigger t
        join pg_class c
          on c.oid = t.tgrelid
        join pg_namespace n
          on n.oid = c.relnamespace
        where n.nspname = 'public'
          and c.relname = 'handovers'
          and t.tgname = 'handovers_manage_audit'
          and not t.tgisinternal
    ) as handover_audit_trigger_still_active,

    (
        select c.relrowsecurity
        from pg_class c
        join pg_namespace n
          on n.oid = c.relnamespace
        where n.nspname = 'public'
          and c.relname = 'handover_actions'
    ) as actions_rls,

    has_table_privilege(
        'authenticated',
        'public.handover_actions',
        'SELECT'
    ) as auth_select,

    has_table_privilege(
        'authenticated',
        'public.handover_actions',
        'INSERT'
    ) as auth_insert,

    has_table_privilege(
        'authenticated',
        'public.handover_actions',
        'UPDATE'
    ) as auth_update,

    not has_table_privilege(
        'authenticated',
        'public.handover_actions',
        'DELETE'
    ) as hard_delete_blocked,

    not has_table_privilege(
        'anon',
        'public.handover_actions',
        'SELECT'
    ) as anon_blocked,

    not has_table_privilege(
        'authenticated',
        'public.organizations',
        'INSERT'
    ) as tenant_org_insert_still_blocked,

    not has_table_privilege(
        'authenticated',
        'public.workspaces',
        'INSERT'
    ) as tenant_workspace_insert_still_blocked,

    exists (
        select 1
        from information_schema.columns
        where table_schema = 'public'
          and table_name = 'handovers'
          and column_name = 'operational_area'
    ) as handover_operational_area_ready,

    exists (
        select 1
        from information_schema.columns
        where table_schema = 'public'
          and table_name = 'handovers'
          and column_name = 'shift_pic'
    ) as handover_shift_pic_ready,

    exists (
        select 1
        from information_schema.columns
        where table_schema = 'public'
          and table_name = 'handovers'
          and column_name = 'operational_condition'
    ) as handover_condition_ready,

    exists (
        select 1
        from information_schema.columns
        where table_schema = 'public'
          and table_name = 'handovers'
          and column_name = 'next_shift_focus'
    ) as handover_next_shift_focus_ready;
