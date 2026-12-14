begin;

-- ============================================================
-- OPSCARRY / SHIFTBRIDGE WEB
-- ACTION CARRY-FORWARD FOUNDATION
--
-- One action keeps one immutable source handover and one ID.
-- Each transfer to another shift is appended to an event history.
-- Shift labels are workspace-defined text, not industry-specific values.
-- ============================================================


-- ============================================================
-- 1. CURRENT CARRY-FORWARD STATE ON THE ACTION
-- ============================================================

alter table public.handover_actions
    add column if not exists target_shift_label text;

alter table public.handover_actions
    add column if not exists target_shift_date date;

alter table public.handover_actions
    add column if not exists carry_forward_reason text;

alter table public.handover_actions
    add column if not exists carry_forward_count integer
        not null default 0;

alter table public.handover_actions
    add column if not exists last_carried_forward_at timestamptz;

alter table public.handover_actions
    add column if not exists last_carried_forward_by uuid;

alter table public.handover_actions
    add column if not exists acknowledgement_status text
        not null default 'not_required';

alter table public.handover_actions
    add column if not exists acknowledgement_note text;

alter table public.handover_actions
    add column if not exists acknowledged_at timestamptz;

alter table public.handover_actions
    add column if not exists acknowledged_by uuid;


alter table public.handover_actions
    drop constraint if exists handover_actions_target_shift_label_length;

alter table public.handover_actions
    add constraint handover_actions_target_shift_label_length
    check (
        target_shift_label is null
        or char_length(btrim(target_shift_label)) between 1 and 80
    );


alter table public.handover_actions
    drop constraint if exists handover_actions_carry_reason_length;

alter table public.handover_actions
    add constraint handover_actions_carry_reason_length
    check (
        carry_forward_reason is null
        or char_length(btrim(carry_forward_reason)) between 3 and 2000
    );


alter table public.handover_actions
    drop constraint if exists handover_actions_carry_count_check;

alter table public.handover_actions
    add constraint handover_actions_carry_count_check
    check (carry_forward_count >= 0);


alter table public.handover_actions
    drop constraint if exists handover_actions_ack_status_check;

alter table public.handover_actions
    add constraint handover_actions_ack_status_check
    check (
        acknowledgement_status in (
            'not_required',
            'pending',
            'accepted',
            'disputed',
            'reassigned'
        )
    );


alter table public.handover_actions
    drop constraint if exists handover_actions_ack_note_length;

alter table public.handover_actions
    add constraint handover_actions_ack_note_length
    check (
        acknowledgement_note is null
        or char_length(acknowledgement_note) <= 2000
    );


alter table public.handover_actions
    drop constraint if exists handover_actions_carry_state_consistent;

alter table public.handover_actions
    add constraint handover_actions_carry_state_consistent
    check (
        (
            carry_forward_count = 0
            and target_shift_label is null
            and target_shift_date is null
            and carry_forward_reason is null
            and last_carried_forward_at is null
            and last_carried_forward_by is null
            and acknowledgement_status = 'not_required'
            and acknowledgement_note is null
            and acknowledged_at is null
            and acknowledged_by is null
        )
        or
        (
            carry_forward_count > 0
            and target_shift_label is not null
            and target_shift_date is not null
            and carry_forward_reason is not null
            and last_carried_forward_at is not null
            and last_carried_forward_by is not null
            and acknowledgement_status <> 'not_required'
            and (
                (
                    acknowledgement_status = 'pending'
                    and acknowledgement_note is null
                    and acknowledged_at is null
                    and acknowledged_by is null
                )
                or
                (
                    acknowledgement_status in (
                        'accepted',
                        'disputed',
                        'reassigned'
                    )
                    and acknowledged_at is not null
                    and acknowledged_by is not null
                )
            )
        )
    );


create index if not exists handover_actions_target_shift_idx
    on public.handover_actions (
        workspace_id,
        target_shift_date,
        target_shift_label,
        acknowledgement_status
    )
    where archived_at is null
      and status = 'open'
      and carry_forward_count > 0;


-- ============================================================
-- 2. APPEND-ONLY ACTION WORKFLOW EVENTS
-- ============================================================

create table if not exists public.handover_action_events (
    id uuid primary key default gen_random_uuid(),

    workspace_id uuid not null
        references public.workspaces(id)
        on update restrict
        on delete restrict,

    action_id uuid not null
        references public.handover_actions(id)
        on update restrict
        on delete restrict,

    event_type text not null,

    from_shift_label text,
    from_shift_date date,
    to_shift_label text,
    to_shift_date date,

    reason text,
    note text,
    owner_name text,

    created_by uuid not null,
    created_at timestamptz not null default now(),

    constraint handover_action_events_type_check
        check (
            event_type in (
                'carried_forward',
                'accepted',
                'disputed',
                'reassigned',
                'completed',
                'reopened'
            )
        ),

    constraint handover_action_events_from_shift_length
        check (
            from_shift_label is null
            or char_length(btrim(from_shift_label)) between 1 and 80
        ),

    constraint handover_action_events_to_shift_length
        check (
            to_shift_label is null
            or char_length(btrim(to_shift_label)) between 1 and 80
        ),

    constraint handover_action_events_reason_length
        check (
            reason is null
            or char_length(btrim(reason)) between 3 and 2000
        ),

    constraint handover_action_events_note_length
        check (
            note is null
            or char_length(note) <= 2000
        ),

    constraint handover_action_events_owner_length
        check (
            owner_name is null
            or char_length(owner_name) <= 160
        )
);


create index if not exists handover_action_events_action_time_idx
    on public.handover_action_events (
        action_id,
        created_at desc
    );


create index if not exists handover_action_events_workspace_time_idx
    on public.handover_action_events (
        workspace_id,
        created_at desc
    );


alter table public.handover_action_events
    enable row level security;


drop policy if exists handover_action_events_select_workspace_member
    on public.handover_action_events;


create policy handover_action_events_select_workspace_member
on public.handover_action_events
for select
to authenticated
using (
    exists (
        select 1
        from public.workspaces w
        where w.id = handover_action_events.workspace_id
    )
);


revoke all on public.handover_action_events
    from public, anon, authenticated;

grant select on public.handover_action_events
    to authenticated;


-- ============================================================
-- 3. PROTECT WORKFLOW FIELDS FROM DIRECT CLIENT MUTATION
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
    workflow_changed boolean;
    workflow_operation text;
begin
    current_user_id := (select auth.uid());

    if current_user_id is null then
        raise exception 'Authenticated user required';
    end if;

    if tg_op = 'INSERT' then
        select h.workspace_id, h.archived_at
        into source_workspace_id, source_archived_at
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

        if new.archived_at is not null or new.archived_by is not null then
            raise exception 'New actions cannot start archived';
        end if;

        if new.carry_forward_count <> 0
           or new.target_shift_label is not null
           or new.target_shift_date is not null
           or new.carry_forward_reason is not null
           or new.last_carried_forward_at is not null
           or new.last_carried_forward_by is not null
           or new.acknowledgement_status <> 'not_required'
           or new.acknowledgement_note is not null
           or new.acknowledged_at is not null
           or new.acknowledged_by is not null then
            raise exception 'New action carry-forward state must start empty';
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

    workflow_changed :=
        new.target_shift_label is distinct from old.target_shift_label
        or new.target_shift_date is distinct from old.target_shift_date
        or new.carry_forward_reason is distinct from old.carry_forward_reason
        or new.carry_forward_count is distinct from old.carry_forward_count
        or new.last_carried_forward_at is distinct from old.last_carried_forward_at
        or new.last_carried_forward_by is distinct from old.last_carried_forward_by
        or new.acknowledgement_status is distinct from old.acknowledgement_status
        or new.acknowledgement_note is distinct from old.acknowledgement_note
        or new.acknowledged_at is distinct from old.acknowledged_at
        or new.acknowledged_by is distinct from old.acknowledged_by;

    workflow_operation := current_setting(
        'opscarry.action_workflow_operation',
        true
    );

    if workflow_changed
       and coalesce(workflow_operation, '') not in (
           'carry_forward',
           'acknowledge'
       ) then
        raise exception 'Carry-forward audit fields require the workflow operation';
    end if;

    if old.status = 'done'
       and new.status = 'done'
       and (content_changed or workflow_changed) then
        raise exception 'Completed action content is locked; reopen first';
    end if;

    if old.status = 'open'
       and new.status = 'done'
       and old.acknowledgement_status in ('pending', 'disputed') then
        raise exception 'Carried-forward action must be accepted or reassigned before completion';
    end if;

    new.created_by := old.created_by;
    new.created_at := old.created_at;
    new.updated_by := current_user_id;
    new.updated_at := now();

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


-- ============================================================
-- 4. ATOMIC CARRY-FORWARD WORKFLOW
-- ============================================================

create or replace function public.carry_forward_handover_action(
    p_action_id uuid,
    p_target_shift_label text,
    p_target_shift_date date,
    p_reason text,
    p_owner_name text,
    p_due_date date default null
)
returns public.handover_actions
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_actor uuid;
    v_action public.handover_actions%rowtype;
    v_source_shift text;
    v_source_date date;
    v_from_shift text;
    v_from_date date;
begin
    v_actor := (select auth.uid());

    if v_actor is null then
        raise exception 'Authenticated user required';
    end if;

    select *
    into v_action
    from public.handover_actions a
    where a.id = p_action_id
    for update;

    if not found or v_action.archived_at is not null then
        raise exception 'Active action not found';
    end if;

    if not private.can_write_workspace(v_action.workspace_id) then
        raise exception 'Workspace write access required';
    end if;

    if v_action.status <> 'open' then
        raise exception 'Only open actions may be carried forward';
    end if;

    if p_target_shift_label is null
       or char_length(btrim(p_target_shift_label)) not between 1 and 80 then
        raise exception 'Target shift is required';
    end if;

    if p_target_shift_date is null then
        raise exception 'Target shift date is required';
    end if;

    if p_reason is null
       or char_length(btrim(p_reason)) not between 3 and 2000 then
        raise exception 'Carry-forward reason must contain 3 to 2000 characters';
    end if;

    if p_owner_name is null
       or char_length(btrim(p_owner_name)) not between 1 and 160 then
        raise exception 'Receiving owner or PIC is required';
    end if;

    select h.shift_label, h.handover_date
    into v_source_shift, v_source_date
    from public.handovers h
    where h.id = v_action.handover_id;

    if v_source_shift is null then
        raise exception 'Source handover not found';
    end if;

    v_from_shift := coalesce(v_action.target_shift_label, v_source_shift);
    v_from_date := coalesce(v_action.target_shift_date, v_source_date);

    if lower(btrim(p_target_shift_label)) = lower(btrim(v_from_shift))
       and p_target_shift_date = v_from_date then
        raise exception 'Target shift must differ from the current shift occurrence';
    end if;

    if p_target_shift_date < v_from_date then
        raise exception 'Target shift date cannot be before the current shift date';
    end if;

    if p_due_date is not null and p_due_date < p_target_shift_date then
        raise exception 'Due date cannot be before the target shift date';
    end if;

    perform set_config(
        'opscarry.action_workflow_operation',
        'carry_forward',
        true
    );

    update public.handover_actions
    set target_shift_label = btrim(p_target_shift_label),
        target_shift_date = p_target_shift_date,
        carry_forward_reason = btrim(p_reason),
        carry_forward_count = carry_forward_count + 1,
        last_carried_forward_at = now(),
        last_carried_forward_by = v_actor,
        acknowledgement_status = 'pending',
        acknowledgement_note = null,
        acknowledged_at = null,
        acknowledged_by = null,
        owner_name = btrim(p_owner_name),
        due_date = p_due_date
    where id = v_action.id
    returning * into v_action;

    insert into public.handover_action_events (
        workspace_id,
        action_id,
        event_type,
        from_shift_label,
        from_shift_date,
        to_shift_label,
        to_shift_date,
        reason,
        owner_name,
        created_by
    ) values (
        v_action.workspace_id,
        v_action.id,
        'carried_forward',
        v_from_shift,
        v_from_date,
        v_action.target_shift_label,
        v_action.target_shift_date,
        v_action.carry_forward_reason,
        v_action.owner_name,
        v_actor
    );

    return v_action;
end;
$$;


revoke all on function public.carry_forward_handover_action(
    uuid, text, date, text, text, date
) from public, anon;

grant execute on function public.carry_forward_handover_action(
    uuid, text, date, text, text, date
) to authenticated;


-- ============================================================
-- 5. RECEIVING-SHIFT ACKNOWLEDGEMENT
-- ============================================================

create or replace function public.acknowledge_handover_action(
    p_action_id uuid,
    p_decision text,
    p_note text default null,
    p_owner_name text default null
)
returns public.handover_actions
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_actor uuid;
    v_action public.handover_actions%rowtype;
    v_note text;
    v_owner text;
begin
    v_actor := (select auth.uid());
    v_note := nullif(btrim(coalesce(p_note, '')), '');
    v_owner := nullif(btrim(coalesce(p_owner_name, '')), '');

    if v_actor is null then
        raise exception 'Authenticated user required';
    end if;

    if p_decision is null
       or p_decision not in ('accepted', 'disputed', 'reassigned') then
        raise exception 'Acknowledgement decision is invalid';
    end if;

    if v_note is not null and char_length(v_note) > 2000 then
        raise exception 'Acknowledgement note cannot exceed 2000 characters';
    end if;

    if p_decision in ('disputed', 'reassigned') and v_note is null then
        raise exception 'A note is required for dispute or reassignment';
    end if;

    if p_decision = 'reassigned'
       and (v_owner is null or char_length(v_owner) > 160) then
        raise exception 'A receiving owner or PIC is required for reassignment';
    end if;

    select *
    into v_action
    from public.handover_actions a
    where a.id = p_action_id
    for update;

    if not found or v_action.archived_at is not null then
        raise exception 'Active action not found';
    end if;

    if not private.can_write_workspace(v_action.workspace_id) then
        raise exception 'Workspace write access required';
    end if;

    if v_action.status <> 'open' then
        raise exception 'Only open actions may be acknowledged';
    end if;

    if v_action.acknowledgement_status not in ('pending', 'disputed') then
        raise exception 'This action is not waiting for acknowledgement';
    end if;

    perform set_config(
        'opscarry.action_workflow_operation',
        'acknowledge',
        true
    );

    update public.handover_actions
    set acknowledgement_status = p_decision,
        acknowledgement_note = v_note,
        acknowledged_at = now(),
        acknowledged_by = v_actor,
        owner_name = case
            when p_decision = 'reassigned' then v_owner
            else owner_name
        end
    where id = v_action.id
    returning * into v_action;

    insert into public.handover_action_events (
        workspace_id,
        action_id,
        event_type,
        from_shift_label,
        from_shift_date,
        to_shift_label,
        to_shift_date,
        note,
        owner_name,
        created_by
    ) values (
        v_action.workspace_id,
        v_action.id,
        p_decision,
        v_action.target_shift_label,
        v_action.target_shift_date,
        v_action.target_shift_label,
        v_action.target_shift_date,
        v_note,
        v_action.owner_name,
        v_actor
    );

    return v_action;
end;
$$;


revoke all on function public.acknowledge_handover_action(
    uuid, text, text, text
) from public, anon;

grant execute on function public.acknowledge_handover_action(
    uuid, text, text, text
) to authenticated;


-- ============================================================
-- 6. COMPLETION / REOPEN EVENT HISTORY
-- ============================================================

create or replace function private.log_handover_action_status_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    if old.status is distinct from new.status then
        insert into public.handover_action_events (
            workspace_id,
            action_id,
            event_type,
            to_shift_label,
            to_shift_date,
            owner_name,
            created_by
        ) values (
            new.workspace_id,
            new.id,
            case when new.status = 'done' then 'completed' else 'reopened' end,
            new.target_shift_label,
            new.target_shift_date,
            new.owner_name,
            (select auth.uid())
        );
    end if;

    return new;
end;
$$;


revoke all on function private.log_handover_action_status_event()
    from public, anon, authenticated;


drop trigger if exists handover_actions_log_status_event
    on public.handover_actions;

create trigger handover_actions_log_status_event
after update of status
on public.handover_actions
for each row
execute function private.log_handover_action_status_event();


-- ============================================================
-- 7. SECURITY / INTEGRITY ASSERTIONS
-- ============================================================

do $$
declare
    events_rls boolean;
    status_trigger_count integer;
begin
    select c.relrowsecurity
    into events_rls
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname = 'handover_action_events';

    if events_rls is not true then
        raise exception 'ACTION EVENT RLS ASSERTION FAILED';
    end if;

    if has_table_privilege(
        'authenticated',
        'public.handover_action_events',
        'INSERT'
    ) then
        raise exception 'DIRECT ACTION EVENT INSERT MUST REMAIN BLOCKED';
    end if;

    if has_table_privilege(
        'authenticated',
        'public.handover_action_events',
        'UPDATE'
    ) then
        raise exception 'ACTION EVENTS MUST BE APPEND-ONLY';
    end if;

    if has_table_privilege(
        'authenticated',
        'public.handover_action_events',
        'DELETE'
    ) then
        raise exception 'ACTION EVENTS MUST NOT BE DELETED';
    end if;

    select count(*)
    into status_trigger_count
    from pg_trigger t
    join pg_class c on c.oid = t.tgrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname = 'handover_actions'
      and t.tgname = 'handover_actions_log_status_event'
      and not t.tgisinternal;

    if status_trigger_count <> 1 then
        raise exception 'ACTION STATUS EVENT TRIGGER ASSERTION FAILED';
    end if;
end;
$$;


commit;


select
    exists (
        select 1
        from information_schema.columns
        where table_schema = 'public'
          and table_name = 'handover_actions'
          and column_name = 'target_shift_label'
    ) as target_shift_ready,

    exists (
        select 1
        from information_schema.tables
        where table_schema = 'public'
          and table_name = 'handover_action_events'
    ) as event_history_ready,

    has_function_privilege(
        'authenticated',
        'public.carry_forward_handover_action(uuid,text,date,text,text,date)',
        'EXECUTE'
    ) as carry_forward_rpc_ready,

    has_function_privilege(
        'authenticated',
        'public.acknowledge_handover_action(uuid,text,text,text)',
        'EXECUTE'
    ) as acknowledgement_rpc_ready;
