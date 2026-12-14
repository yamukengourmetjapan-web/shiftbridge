begin;

-- ============================================================
-- SHIFTBRIDGE WEB
-- PHASE 1F-A
-- SAFETY & SITE + PRIVATE PHOTO STORAGE FOUNDATION
-- ============================================================


-- ============================================================
-- 1. READ ACCESS HELPER
-- ============================================================

create or replace function private.can_read_workspace(
    p_workspace_id uuid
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
        where w.id = p_workspace_id
          and w.is_active = true
          and m.user_id = (select auth.uid())
    );
$$;

revoke all on function private.can_read_workspace(uuid)
    from public, anon;

grant execute on function private.can_read_workspace(uuid)
    to authenticated;


-- ============================================================
-- 2. SAFE STORAGE PATH UUID PARSER
--
-- Canonical object path:
-- workspace_uuid / record_uuid / photo_uuid / filename
-- ============================================================

create or replace function private.storage_path_uuid(
    p_path text,
    p_position integer
)
returns uuid
language plpgsql
immutable
strict
set search_path = ''
as $$
declare
    value_text text;
begin
    value_text := split_part(p_path, '/', p_position);

    if value_text is null or value_text = '' then
        return null;
    end if;

    return value_text::uuid;

exception
    when invalid_text_representation then
        return null;
end;
$$;

revoke all on function private.storage_path_uuid(text, integer)
    from public, anon;

grant execute on function private.storage_path_uuid(text, integer)
    to authenticated;


-- ============================================================
-- 3. SAFETY / SITE OPERATIONAL TABLE
-- ============================================================

create table if not exists public.safety_site_records (
    id uuid primary key default gen_random_uuid(),

    workspace_id uuid not null
        references public.workspaces(id)
        on update restrict
        on delete restrict,

    observation_date date not null default current_date,

    record_type text not null,
    title text not null,
    description text,

    operational_area text,
    reporter_name text,

    severity text not null default 'medium',
    status text not null default 'open',

    created_by uuid not null,
    updated_by uuid not null,
    resolved_by uuid,
    archived_by uuid,

    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    resolved_at timestamptz,
    archived_at timestamptz,

    constraint safety_site_record_type_check
        check (
            record_type in (
                'safety_observation',
                'site_condition'
            )
        ),

    constraint safety_site_title_length
        check (
            char_length(trim(title)) between 2 and 200
        ),

    constraint safety_site_description_length
        check (
            description is null
            or char_length(description) <= 10000
        ),

    constraint safety_site_operational_area_length
        check (
            operational_area is null
            or char_length(operational_area) <= 160
        ),

    constraint safety_site_reporter_name_length
        check (
            reporter_name is null
            or char_length(reporter_name) <= 160
        ),

    constraint safety_site_severity_check
        check (
            severity in (
                'low',
                'medium',
                'high',
                'critical'
            )
        ),

    constraint safety_site_status_check
        check (
            status in (
                'open',
                'resolved'
            )
        )
);


create index if not exists safety_site_workspace_active_idx
    on public.safety_site_records (
        workspace_id,
        archived_at,
        status,
        observation_date desc
    );


create index if not exists safety_site_workspace_severity_idx
    on public.safety_site_records (
        workspace_id,
        severity,
        observation_date desc
    )
    where archived_at is null;


-- ============================================================
-- 4. SAFETY / SITE AUDIT TRIGGER
-- ============================================================

create or replace function private.manage_safety_site_audit()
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
            raise exception 'New safety/site records must start open';
        end if;

        if new.archived_at is not null
           or new.archived_by is not null then
            raise exception 'New safety/site records cannot start archived';
        end if;

        new.created_by := current_user_id;
        new.updated_by := current_user_id;

        new.created_at := coalesce(new.created_at, now());
        new.updated_at := now();

        new.resolved_at := null;
        new.resolved_by := null;

        new.archived_at := null;
        new.archived_by := null;

        return new;
    end if;


    if old.archived_at is not null then
        raise exception 'Archived safety/site records are immutable';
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
        new.observation_date is distinct from old.observation_date
        or new.record_type is distinct from old.record_type
        or new.title is distinct from old.title
        or new.description is distinct from old.description
        or new.operational_area is distinct from old.operational_area
        or new.reporter_name is distinct from old.reporter_name
        or new.severity is distinct from old.severity;


    -- Resolved operational content must be reopened before editing.
    if old.status = 'resolved'
       and new.status = 'resolved'
       and content_changed then
        raise exception
            'Resolved safety/site content is locked; reopen first';
    end if;


    new.created_by := old.created_by;
    new.created_at := old.created_at;

    new.updated_by := current_user_id;
    new.updated_at := now();


    -- Resolution workflow.
    if old.status = 'open'
       and new.status = 'resolved' then

        new.resolved_at := now();
        new.resolved_by := current_user_id;

    elsif old.status = 'resolved'
       and new.status = 'open' then

        new.resolved_at := null;
        new.resolved_by := null;

    elsif new.status = 'resolved' then

        new.resolved_at := old.resolved_at;
        new.resolved_by := old.resolved_by;

    else

        new.resolved_at := null;
        new.resolved_by := null;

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


revoke all on function private.manage_safety_site_audit()
    from public, anon, authenticated;


drop trigger if exists safety_site_manage_audit
    on public.safety_site_records;


create trigger safety_site_manage_audit
before insert or update
on public.safety_site_records
for each row
execute function private.manage_safety_site_audit();


-- ============================================================
-- 5. PHOTO METADATA TABLE
--
-- Operational photo metadata remains auditable even if object
-- bytes are eventually cleaned from private storage.
-- ============================================================

create table if not exists public.safety_site_photos (
    id uuid primary key default gen_random_uuid(),

    workspace_id uuid not null
        references public.workspaces(id)
        on update restrict
        on delete restrict,

    safety_site_record_id uuid not null
        references public.safety_site_records(id)
        on update restrict
        on delete restrict,

    object_path text not null unique,
    original_name text not null,
    mime_type text not null,
    file_size bigint not null,

    caption text,

    created_by uuid not null,
    updated_by uuid not null,
    archived_by uuid,

    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    archived_at timestamptz,

    constraint safety_site_photo_original_name_length
        check (
            char_length(original_name) between 1 and 255
        ),

    constraint safety_site_photo_mime_type_check
        check (
            mime_type in (
                'image/jpeg',
                'image/png',
                'image/webp'
            )
        ),

    constraint safety_site_photo_file_size_check
        check (
            file_size > 0
            and file_size <= 10485760
        ),

    constraint safety_site_photo_caption_length
        check (
            caption is null
            or char_length(caption) <= 1000
        ),

    constraint safety_site_photo_object_path_length
        check (
            char_length(object_path) between 10 and 1024
        )
);


create index if not exists safety_site_photos_record_active_idx
    on public.safety_site_photos (
        safety_site_record_id,
        archived_at,
        created_at
    );


create index if not exists safety_site_photos_workspace_idx
    on public.safety_site_photos (
        workspace_id,
        archived_at,
        created_at desc
    );


-- ============================================================
-- 6. PHOTO METADATA AUDIT / TRACEABILITY TRIGGER
-- ============================================================

create or replace function private.manage_safety_site_photo_audit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    current_user_id uuid;
    parent_workspace_id uuid;
    parent_status text;
    parent_archived_at timestamptz;
    expected_prefix text;
begin
    current_user_id := (select auth.uid());

    if current_user_id is null then
        raise exception 'Authenticated user required';
    end if;


    select
        r.workspace_id,
        r.status,
        r.archived_at
    into
        parent_workspace_id,
        parent_status,
        parent_archived_at
    from public.safety_site_records r
    where r.id = new.safety_site_record_id;


    if parent_workspace_id is null then
        raise exception 'Safety/site source record not found';
    end if;


    if parent_workspace_id <> new.workspace_id then
        raise exception
            'Photo workspace must match safety/site record workspace';
    end if;


    if parent_archived_at is not null then
        raise exception
            'Cannot modify photos on archived safety/site record';
    end if;


    if parent_status <> 'open' then
        raise exception
            'Safety/site record must be open before modifying photos';
    end if;


    if tg_op = 'INSERT' then

        if new.archived_at is not null
           or new.archived_by is not null then
            raise exception 'New photos cannot start archived';
        end if;


        expected_prefix :=
            new.workspace_id::text
            || '/'
            || new.safety_site_record_id::text
            || '/'
            || new.id::text
            || '/';


        if left(
            new.object_path,
            char_length(expected_prefix)
        ) <> expected_prefix then
            raise exception
                'Photo object path does not match canonical workspace/record/photo path';
        end if;


        if not exists (
            select 1
            from storage.objects o
            where o.bucket_id = 'shiftbridge-safety-site'
              and o.name = new.object_path
        ) then
            raise exception
                'Photo storage object must exist before metadata registration';
        end if;


        new.created_by := current_user_id;
        new.updated_by := current_user_id;

        new.created_at := coalesce(new.created_at, now());
        new.updated_at := now();

        new.archived_at := null;
        new.archived_by := null;

        return new;
    end if;


    if old.archived_at is not null then
        raise exception 'Archived photo metadata is immutable';
    end if;


    if new.workspace_id is distinct from old.workspace_id then
        raise exception 'workspace_id is immutable';
    end if;


    if new.safety_site_record_id
       is distinct from old.safety_site_record_id then
        raise exception 'safety_site_record_id is immutable';
    end if;


    if new.object_path is distinct from old.object_path then
        raise exception 'object_path is immutable';
    end if;


    if new.original_name is distinct from old.original_name then
        raise exception 'original_name is immutable';
    end if;


    if new.mime_type is distinct from old.mime_type then
        raise exception 'mime_type is immutable';
    end if;


    if new.file_size is distinct from old.file_size then
        raise exception 'file_size is immutable';
    end if;


    if new.created_by is distinct from old.created_by then
        raise exception 'created_by is immutable';
    end if;


    if new.created_at is distinct from old.created_at then
        raise exception 'created_at is immutable';
    end if;


    new.created_by := old.created_by;
    new.created_at := old.created_at;

    new.updated_by := current_user_id;
    new.updated_at := now();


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


revoke all on function private.manage_safety_site_photo_audit()
    from public, anon, authenticated;


drop trigger if exists safety_site_photos_manage_audit
    on public.safety_site_photos;


create trigger safety_site_photos_manage_audit
before insert or update
on public.safety_site_photos
for each row
execute function private.manage_safety_site_photo_audit();


-- ============================================================
-- 7. RLS - SAFETY / SITE RECORDS
-- ============================================================

alter table public.safety_site_records
    enable row level security;


drop policy if exists safety_site_select_workspace_member
    on public.safety_site_records;


create policy safety_site_select_workspace_member
on public.safety_site_records
for select
to authenticated
using (
    private.can_read_workspace(workspace_id)
);


drop policy if exists safety_site_insert_workspace_writer
    on public.safety_site_records;


create policy safety_site_insert_workspace_writer
on public.safety_site_records
for insert
to authenticated
with check (
    private.can_write_workspace(workspace_id)
    and created_by = (select auth.uid())
    and updated_by = (select auth.uid())
    and status = 'open'
    and resolved_at is null
    and resolved_by is null
    and archived_at is null
    and archived_by is null
);


drop policy if exists safety_site_update_workspace_writer
    on public.safety_site_records;


create policy safety_site_update_workspace_writer
on public.safety_site_records
for update
to authenticated
using (
    private.can_write_workspace(workspace_id)
)
with check (
    private.can_write_workspace(workspace_id)
);


-- ============================================================
-- 8. RLS - PHOTO METADATA
-- ============================================================

alter table public.safety_site_photos
    enable row level security;


drop policy if exists safety_site_photos_select_workspace_member
    on public.safety_site_photos;


create policy safety_site_photos_select_workspace_member
on public.safety_site_photos
for select
to authenticated
using (
    private.can_read_workspace(workspace_id)
);


drop policy if exists safety_site_photos_insert_workspace_writer
    on public.safety_site_photos;


create policy safety_site_photos_insert_workspace_writer
on public.safety_site_photos
for insert
to authenticated
with check (
    private.can_write_workspace(workspace_id)
    and created_by = (select auth.uid())
    and updated_by = (select auth.uid())
    and archived_at is null
    and archived_by is null
);


drop policy if exists safety_site_photos_update_workspace_writer
    on public.safety_site_photos;


create policy safety_site_photos_update_workspace_writer
on public.safety_site_photos
for update
to authenticated
using (
    private.can_write_workspace(workspace_id)
)
with check (
    private.can_write_workspace(workspace_id)
);


-- ============================================================
-- 9. TABLE PRIVILEGES
-- ============================================================

revoke all on public.safety_site_records
    from public, anon;

revoke all on public.safety_site_photos
    from public, anon;


revoke delete on public.safety_site_records
    from authenticated;

revoke delete on public.safety_site_photos
    from authenticated;


grant select, insert, update
    on public.safety_site_records
    to authenticated;

grant select, insert, update
    on public.safety_site_photos
    to authenticated;


-- ============================================================
-- 10. PRIVATE STORAGE BUCKET
-- ============================================================

insert into storage.buckets (
    id,
    name,
    public,
    file_size_limit,
    allowed_mime_types
)
values (
    'shiftbridge-safety-site',
    'shiftbridge-safety-site',
    false,
    10485760,
    array[
        'image/jpeg',
        'image/png',
        'image/webp'
    ]::text[]
)
on conflict (id)
do update set
    public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;


-- ============================================================
-- 11. STORAGE SELECT POLICY
--
-- Photo bytes are readable only when:
-- - authenticated user can read the workspace
-- - matching metadata exists
-- - metadata is still active
-- ============================================================

drop policy if exists "ShiftBridge safety photos read active"
    on storage.objects;


create policy "ShiftBridge safety photos read active"
on storage.objects
for select
to authenticated
using (
    bucket_id = 'shiftbridge-safety-site'
    and private.can_read_workspace(
        private.storage_path_uuid(name, 1)
    )
    and exists (
        select 1
        from public.safety_site_photos p
        where p.object_path = name
          and p.workspace_id =
              private.storage_path_uuid(name, 1)
          and p.archived_at is null
    )
);


-- ============================================================
-- 12. STORAGE INSERT POLICY
--
-- Upload may occur only into:
-- workspace / OPEN record / photo UUID / filename
-- ============================================================

drop policy if exists "ShiftBridge safety photos upload"
    on storage.objects;


create policy "ShiftBridge safety photos upload"
on storage.objects
for insert
to authenticated
with check (
    bucket_id = 'shiftbridge-safety-site'

    and private.can_write_workspace(
        private.storage_path_uuid(name, 1)
    )

    and private.storage_path_uuid(name, 2) is not null

    and private.storage_path_uuid(name, 3) is not null

    and exists (
        select 1
        from public.safety_site_records r
        where r.id = private.storage_path_uuid(name, 2)
          and r.workspace_id =
              private.storage_path_uuid(name, 1)
          and r.status = 'open'
          and r.archived_at is null
    )
);


-- ============================================================
-- 13. STORAGE DELETE POLICY
--
-- Active registered photos cannot be physically deleted.
--
-- DELETE is allowed only when:
-- - no metadata exists yet (failed/orphan upload cleanup), OR
-- - metadata has already been soft-archived.
-- ============================================================

drop policy if exists "ShiftBridge safety photos cleanup"
    on storage.objects;


create policy "ShiftBridge safety photos cleanup"
on storage.objects
for delete
to authenticated
using (
    bucket_id = 'shiftbridge-safety-site'

    and private.can_write_workspace(
        private.storage_path_uuid(name, 1)
    )

    and (
        not exists (
            select 1
            from public.safety_site_photos p
            where p.object_path = name
        )

        or exists (
            select 1
            from public.safety_site_photos p
            where p.object_path = name
              and p.archived_at is not null
        )
    )
);


-- No storage UPDATE policy is intentionally created.
-- Existing objects cannot be overwritten/upserted by browser clients.


-- ============================================================
-- 14. SECURITY ASSERTIONS
-- ============================================================

do $$
declare
    safety_trigger_count integer;
    photo_trigger_count integer;
    safety_rls boolean;
    photo_rls boolean;
    bucket_is_private boolean;
    storage_policy_count integer;
begin

    select count(*)
    into safety_trigger_count
    from pg_trigger t
    join pg_class c
      on c.oid = t.tgrelid
    join pg_namespace n
      on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname = 'safety_site_records'
      and t.tgname = 'safety_site_manage_audit'
      and not t.tgisinternal;


    if safety_trigger_count <> 1 then
        raise exception
            'SAFETY/SITE AUDIT TRIGGER ASSERTION FAILED';
    end if;


    select count(*)
    into photo_trigger_count
    from pg_trigger t
    join pg_class c
      on c.oid = t.tgrelid
    join pg_namespace n
      on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname = 'safety_site_photos'
      and t.tgname = 'safety_site_photos_manage_audit'
      and not t.tgisinternal;


    if photo_trigger_count <> 1 then
        raise exception
            'PHOTO AUDIT TRIGGER ASSERTION FAILED';
    end if;


    select c.relrowsecurity
    into safety_rls
    from pg_class c
    join pg_namespace n
      on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname = 'safety_site_records';


    if safety_rls is not true then
        raise exception
            'SAFETY/SITE RLS ASSERTION FAILED';
    end if;


    select c.relrowsecurity
    into photo_rls
    from pg_class c
    join pg_namespace n
      on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname = 'safety_site_photos';


    if photo_rls is not true then
        raise exception
            'PHOTO METADATA RLS ASSERTION FAILED';
    end if;


    select (b.public = false)
    into bucket_is_private
    from storage.buckets b
    where b.id = 'shiftbridge-safety-site';


    if bucket_is_private is not true then
        raise exception
            'PRIVATE STORAGE BUCKET ASSERTION FAILED';
    end if;


    select count(*)
    into storage_policy_count
    from pg_policies p
    where p.schemaname = 'storage'
      and p.tablename = 'objects'
      and p.policyname in (
          'ShiftBridge safety photos read active',
          'ShiftBridge safety photos upload',
          'ShiftBridge safety photos cleanup'
      );


    if storage_policy_count <> 3 then
        raise exception
            'STORAGE POLICY ASSERTION FAILED';
    end if;


    if has_table_privilege(
        'authenticated',
        'public.safety_site_records',
        'DELETE'
    ) then
        raise exception
            'HARD DELETE REGRESSION: safety_site_records';
    end if;


    if has_table_privilege(
        'authenticated',
        'public.safety_site_photos',
        'DELETE'
    ) then
        raise exception
            'HARD DELETE REGRESSION: safety_site_photos';
    end if;


    if has_table_privilege(
        'anon',
        'public.safety_site_records',
        'SELECT'
    ) then
        raise exception
            'ANON ACCESS REGRESSION: safety_site_records';
    end if;


    if has_table_privilege(
        'anon',
        'public.safety_site_photos',
        'SELECT'
    ) then
        raise exception
            'ANON ACCESS REGRESSION: safety_site_photos';
    end if;

end;
$$;


commit;


-- ============================================================
-- 15. VERIFICATION OUTPUT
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
          and c.relname = 'safety_site_records'
          and t.tgname = 'safety_site_manage_audit'
          and not t.tgisinternal
    ) as safety_audit_trigger_active,

    (
        select count(*) = 1
        from pg_trigger t
        join pg_class c
          on c.oid = t.tgrelid
        join pg_namespace n
          on n.oid = c.relnamespace
        where n.nspname = 'public'
          and c.relname = 'safety_site_photos'
          and t.tgname = 'safety_site_photos_manage_audit'
          and not t.tgisinternal
    ) as photo_audit_trigger_active,

    (
        select c.relrowsecurity
        from pg_class c
        join pg_namespace n
          on n.oid = c.relnamespace
        where n.nspname = 'public'
          and c.relname = 'safety_site_records'
    ) as safety_rls,

    (
        select c.relrowsecurity
        from pg_class c
        join pg_namespace n
          on n.oid = c.relnamespace
        where n.nspname = 'public'
          and c.relname = 'safety_site_photos'
    ) as photo_metadata_rls,

    has_table_privilege(
        'authenticated',
        'public.safety_site_records',
        'SELECT'
    ) as safety_auth_select,

    has_table_privilege(
        'authenticated',
        'public.safety_site_records',
        'INSERT'
    ) as safety_auth_insert,

    has_table_privilege(
        'authenticated',
        'public.safety_site_records',
        'UPDATE'
    ) as safety_auth_update,

    not has_table_privilege(
        'authenticated',
        'public.safety_site_records',
        'DELETE'
    ) as safety_hard_delete_blocked,

    not has_table_privilege(
        'authenticated',
        'public.safety_site_photos',
        'DELETE'
    ) as photo_metadata_hard_delete_blocked,

    not has_table_privilege(
        'anon',
        'public.safety_site_records',
        'SELECT'
    ) as safety_anon_blocked,

    not has_table_privilege(
        'anon',
        'public.safety_site_photos',
        'SELECT'
    ) as photo_metadata_anon_blocked,

    (
        select b.public = false
        from storage.buckets b
        where b.id = 'shiftbridge-safety-site'
    ) as private_bucket,

    (
        select count(*) = 3
        from pg_policies p
        where p.schemaname = 'storage'
          and p.tablename = 'objects'
          and p.policyname in (
              'ShiftBridge safety photos read active',
              'ShiftBridge safety photos upload',
              'ShiftBridge safety photos cleanup'
          )
    ) as storage_policies_ready,

    has_function_privilege(
        'authenticated',
        'private.can_read_workspace(uuid)',
        'EXECUTE'
    ) as read_helper_ready,

    has_function_privilege(
        'authenticated',
        'private.can_write_workspace(uuid)',
        'EXECUTE'
    ) as write_helper_still_ready;
