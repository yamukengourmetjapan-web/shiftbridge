begin;

-- ============================================================
-- SHIFTBRIDGE WEB
-- PHASE 1G-A
-- EQUIPMENT OPERATIONAL STATUS FOUNDATION
--
-- Each row represents an operational equipment status record.
-- Records retain history instead of overwriting previous states.
-- ============================================================


-- ============================================================
-- 1. EQUIPMENT STATUS TABLE
-- ============================================================

create table if not exists public.equipment_status_records (
    id uuid primary key default gen_random_uuid(),

    workspace_id uuid not null
        references public.workspaces(id)
        on update restrict
        on delete restrict,

    observed_at timestamptz not null default now(),

    equipment_name text not null,
    asset_code text,
    equipment_type text,

    operational_area text,
    operator_pic text,

    condition text not null default 'available',
    workflow_status text not null default 'active',

    notes text,
    is_critical boolean not null default false,

    created_by uuid not null,
    updated_by uuid not null,
    restored_by uuid,
    archived_by uuid,

    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    restored_at timestamptz,
    archived_at timestamptz,

    constraint equipment_name_length
        check (
            char_length(trim(equipment_name))
            between 2 and 160
        ),

    constraint equipment_asset_code_length
        check (
            asset_code is null
            or char_length(asset_code) <= 80
        ),

    constraint equipment_type_length
        check (
            equipment_type is null
            or char_length(equipment_type) <= 120
        ),

    constraint equipment_operational_area_length
        check (
            operational_area is null
            or char_length(operational_area) <= 160
        ),

    constraint equipment_operator_pic_length
        check (
            operator_pic is null
            or char_length(operator_pic) <= 160
        ),

    constraint equipment_condition_check
        check (
            condition in (
                'available',
                'attention',
                'restricted',
                'down'
            )
        ),

    constraint equipment_workflow_status_check
        check (
            workflow_status in (
                'active',
                'restored'
            )
        ),

    constraint equipment_notes_length
        check (
            notes is null
            or char_length(notes) <= 10000
        )
);


-- ============================================================
-- 2. INDEXES
-- ============================================================

create index if not exists equipment_workspace_active_idx
    on public.equipment_status_records (
        workspace_id,
        archived_at,
        workflow_status,
        observed_at desc
    );


create index if not exists equipment_workspace_condition_idx
    on public.equipment_status_records (
        workspace_id,
        condition,
        observed_at desc
    )
    where archived_at is null;


create index if not exists equipment_workspace_asset_idx
    on public.equipment_status_records (
        workspace_id,
        asset_code,
        observed_at desc
    )
    where archived_at is null;


-- ============================================================
-- 3. DATABASE-CONTROLLED AUDIT + WORKFLOW
-- ============================================================

create or replace function private.manage_equipment_status_audit()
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

        if new.workflow_status <> 'active' then
            raise exception
                'New equipment records must start active';
        end if;


        if new.archived_at is not null
           or new.archived_by is not null then
            raise exception
                'New equipment records cannot start archived';
        end if;


        new.created_by := current_user_id;
        new.updated_by := current_user_id;

        new.created_at := coalesce(new.created_at, now());
        new.updated_at := now();

        new.restored_at := null;
        new.restored_by := null;

        new.archived_at := null;
        new.archived_by := null;

        return new;

    end if;


    -- Archived records are permanently immutable.
    if old.archived_at is not null then
        raise exception
            'Archived equipment records are immutable';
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
        new.observed_at is distinct from old.observed_at
        or new.equipment_name is distinct from old.equipment_name
        or new.asset_code is distinct from old.asset_code
        or new.equipment_type is distinct from old.equipment_type
        or new.operational_area is distinct from old.operational_area
        or new.operator_pic is distinct from old.operator_pic
        or new.condition is distinct from old.condition
        or new.notes is distinct from old.notes
        or new.is_critical is distinct from old.is_critical;


    -- Restored records must be reopened before editing.
    if old.workflow_status = 'restored'
       and new.workflow_status = 'restored'
       and content_changed then

        raise exception
            'Restored equipment record is locked; reopen first';

    end if;


    new.created_by := old.created_by;
    new.created_at := old.created_at;

    new.updated_by := current_user_id;
    new.updated_at := now();


    -- Restore workflow.
    if old.workflow_status = 'active'
       and new.workflow_status = 'restored' then

        new.restored_at := now();
        new.restored_by := current_user_id;

    elsif old.workflow_status = 'restored'
       and new.workflow_status = 'active' then

        new.restored_at := null;
        new.restored_by := null;

    elsif new.workflow_status = 'restored' then

        new.restored_at := old.restored_at;
        new.restored_by := old.restored_by;

    else

        new.restored_at := null;
        new.restored_by := null;

    end if;


    -- Soft archive.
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


revoke all on function private.manage_equipment_status_audit()
    from public, anon, authenticated;


drop trigger if exists equipment_status_manage_audit
    on public.equipment_status_records;


create trigger equipment_status_manage_audit
before insert or update
on public.equipment_status_records
for each row
execute function private.manage_equipment_status_audit();


-- ============================================================
-- 4. ROW LEVEL SECURITY
-- ============================================================

alter table public.equipment_status_records
    enable row level security;


drop policy if exists equipment_select_workspace_member
    on public.equipment_status_records;


create policy equipment_select_workspace_member
on public.equipment_status_records
for select
to authenticated
using (
    private.can_read_workspace(workspace_id)
);


drop policy if exists equipment_insert_workspace_writer
    on public.equipment_status_records;


create policy equipment_insert_workspace_writer
on public.equipment_status_records
for insert
to authenticated
with check (
    private.can_write_workspace(workspace_id)

    and created_by = (select auth.uid())
    and updated_by = (select auth.uid())

    and workflow_status = 'active'

    and restored_at is null
    and restored_by is null

    and archived_at is null
    and archived_by is null
);


drop policy if exists equipment_update_workspace_writer
    on public.equipment_status_records;


create policy equipment_update_workspace_writer
on public.equipment_status_records
for update
to authenticated
using (
    private.can_write_workspace(workspace_id)
)
with check (
    private.can_write_workspace(workspace_id)
);


-- ============================================================
-- 5. PRIVILEGES
-- ============================================================

revoke all on public.equipment_status_records
    from public, anon;


revoke delete on public.equipment_status_records
    from authenticated;


grant select, insert, update
    on public.equipment_status_records
    to authenticated;


-- ============================================================
-- 6. SECURITY / REGRESSION ASSERTIONS
-- ============================================================

do $$
declare
    trigger_count integer;
    equipment_rls boolean;
begin

    select count(*)
    into trigger_count
    from pg_trigger t
    join pg_class c
      on c.oid = t.tgrelid
    join pg_namespace n
      on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname = 'equipment_status_records'
      and t.tgname = 'equipment_status_manage_audit'
      and not t.tgisinternal;


    if trigger_count <> 1 then
        raise exception
            'EQUIPMENT AUDIT TRIGGER ASSERTION FAILED';
    end if;


    select c.relrowsecurity
    into equipment_rls
    from pg_class c
    join pg_namespace n
      on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname = 'equipment_status_records';


    if equipment_rls is not true then
        raise exception
            'EQUIPMENT RLS ASSERTION FAILED';
    end if;


    if has_table_privilege(
        'authenticated',
        'public.equipment_status_records',
        'DELETE'
    ) then
        raise exception
            'HARD DELETE REGRESSION: equipment_status_records';
    end if;


    if has_table_privilege(
        'anon',
        'public.equipment_status_records',
        'SELECT'
    ) then
        raise exception
            'ANON ACCESS REGRESSION: equipment_status_records';
    end if;


    if not has_function_privilege(
        'authenticated',
        'private.can_read_workspace(uuid)',
        'EXECUTE'
    ) then
        raise exception
            'WORKSPACE READ HELPER REGRESSION';
    end if;


    if not has_function_privilege(
        'authenticated',
        'private.can_write_workspace(uuid)',
        'EXECUTE'
    ) then
        raise exception
            'WORKSPACE WRITE HELPER REGRESSION';
    end if;


    if has_table_privilege(
        'authenticated',
        'public.organizations',
        'INSERT'
    ) then
        raise exception
            'TENANT INSERT REGRESSION: organizations';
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


commit;


-- ============================================================
-- 7. VERIFICATION OUTPUT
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
          and c.relname = 'equipment_status_records'
          and t.tgname = 'equipment_status_manage_audit'
          and not t.tgisinternal
    ) as equipment_audit_trigger_active,

    (
        select c.relrowsecurity
        from pg_class c
        join pg_namespace n
          on n.oid = c.relnamespace
        where n.nspname = 'public'
          and c.relname = 'equipment_status_records'
    ) as equipment_rls,

    has_table_privilege(
        'authenticated',
        'public.equipment_status_records',
        'SELECT'
    ) as auth_select,

    has_table_privilege(
        'authenticated',
        'public.equipment_status_records',
        'INSERT'
    ) as auth_insert,

    has_table_privilege(
        'authenticated',
        'public.equipment_status_records',
        'UPDATE'
    ) as auth_update,

    not has_table_privilege(
        'authenticated',
        'public.equipment_status_records',
        'DELETE'
    ) as hard_delete_blocked,

    not has_table_privilege(
        'anon',
        'public.equipment_status_records',
        'SELECT'
    ) as anon_blocked,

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
