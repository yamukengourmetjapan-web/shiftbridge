begin;

-- ============================================================
-- SHIFTBRIDGE WEB
-- PHASE 1E-B - HANDOVER WORKFLOW INTEGRITY
--
-- Goals:
-- - new records always start OPEN and unarchived
-- - workspace / creation identity stays immutable
-- - audit actor/timestamp fields are database-controlled
-- - COMPLETED content is locked until explicitly reopened
-- - ARCHIVED records are permanently immutable
-- - hard DELETE remains unavailable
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

    -- Archived rows are immutable forever.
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
        or new.is_critical is distinct from old.is_critical;

    -- A completed record must be reopened before content editing.
    if old.status = 'completed'
       and new.status = 'completed'
       and content_changed then
        raise exception 'Completed handover content is locked; reopen first';
    end if;

    -- Database controls all audit fields.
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

    -- Archive transition is one-way. If the client requests archive,
    -- the database replaces the supplied timestamp/actor.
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

drop trigger if exists handovers_manage_audit
    on public.handovers;

create trigger handovers_manage_audit
before insert or update on public.handovers
for each row
execute function private.manage_handover_audit();


-- ============================================================
-- INSERT POLICY HARDENING
-- ============================================================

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
    and status = 'open'
    and archived_at is null
    and archived_by is null
    and completed_at is null
    and completed_by is null
);


-- ============================================================
-- SECURITY ASSERTIONS
-- ============================================================

do $$
declare
    trigger_count integer;
begin
    select count(*)
      into trigger_count
      from pg_trigger t
      join pg_class c on c.oid = t.tgrelid
      join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public'
       and c.relname = 'handovers'
       and t.tgname = 'handovers_manage_audit'
       and not t.tgisinternal;

    if trigger_count <> 1 then
        raise exception 'HANDOVER AUDIT TRIGGER ASSERTION FAILED';
    end if;

    if has_table_privilege(
        'authenticated',
        'public.handovers',
        'DELETE'
    ) then
        raise exception 'HARD DELETE REGRESSION: handovers';
    end if;

    if has_table_privilege(
        'anon',
        'public.handovers',
        'SELECT'
    ) then
        raise exception 'ANON ACCESS REGRESSION: handovers';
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
-- VERIFICATION OUTPUT
-- ============================================================

select
    (
        select count(*) = 1
        from pg_trigger t
        join pg_class c on c.oid = t.tgrelid
        join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public'
          and c.relname = 'handovers'
          and t.tgname = 'handovers_manage_audit'
          and not t.tgisinternal
    ) as audit_trigger_active,

    (
        select c.relrowsecurity
        from pg_class c
        join pg_namespace n on n.oid = c.relnamespace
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
