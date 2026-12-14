-- ============================================================
-- ShiftBridge Web
-- Phase 1K-A - Team Invitation + Access Security Foundation
--
-- Security model:
-- - direct browser INSERT/UPDATE/DELETE on organization_members
--   remains blocked
-- - invitations are created through controlled RPC
-- - invited users accept only invitations matching their
--   authenticated account email
-- - Owner/Admin may manage invitations
-- - Owner has stronger role-management authority than Admin
-- - last Owner protection is database-enforced
-- - current product remains single-organization per user
-- ============================================================

-- ============================================================
-- 1. ORGANIZATION INVITATIONS
-- ============================================================

create table public.organization_invitations (
    id uuid primary key default gen_random_uuid(),

    organization_id uuid not null
        references public.organizations(id)
        on delete cascade,

    invitee_email text not null,

    invited_role text not null
        check (
            invited_role in (
                'admin',
                'member',
                'viewer'
            )
        ),

    status text not null default 'pending'
        check (
            status in (
                'pending',
                'accepted',
                'revoked'
            )
        ),

    created_by uuid not null
        references auth.users(id),

    accepted_by uuid
        references auth.users(id)
        on delete set null,

    created_at timestamptz not null default now(),
    expires_at timestamptz not null
        default (now() + interval '14 days'),

    accepted_at timestamptz,
    revoked_at timestamptz,

    constraint organization_invitations_email_length
        check (
            char_length(invitee_email)
            between 3 and 320
        ),

    constraint organization_invitations_email_normalized
        check (
            invitee_email =
            lower(btrim(invitee_email))
        ),

    constraint organization_invitations_expiry
        check (
            expires_at > created_at
        ),

    constraint organization_invitations_acceptance_integrity
        check (
            (
                status = 'accepted'
                and accepted_by is not null
                and accepted_at is not null
                and revoked_at is null
            )
            or
            (
                status = 'revoked'
                and accepted_by is null
                and accepted_at is null
                and revoked_at is not null
            )
            or
            (
                status = 'pending'
                and accepted_by is null
                and accepted_at is null
                and revoked_at is null
            )
        )
);

create unique index organization_invitations_pending_email_unique
    on public.organization_invitations (
        organization_id,
        lower(invitee_email)
    )
    where status = 'pending';

create index organization_invitations_email_lookup
    on public.organization_invitations (
        lower(invitee_email),
        status,
        expires_at
    );

-- ============================================================
-- 2. RLS + DIRECT PRIVILEGE LOCK
-- ============================================================

alter table public.organization_invitations
    enable row level security;

revoke all on public.organization_invitations
    from anon, authenticated;

-- No direct browser table grants are intentionally created.
-- Access is provided only through controlled RPCs.

-- ============================================================
-- 3. AUTHENTICATED USER EMAIL HELPER
-- ============================================================

create or replace function private.current_user_email()
returns text
language sql
stable
security definer
set search_path = pg_catalog, auth
as $$
    select lower(btrim(u.email))
    from auth.users u
    where u.id = (select auth.uid());
$$;

revoke all on function private.current_user_email()
    from public, anon, authenticated;

-- Internal use only.
-- Browser clients do not require direct EXECUTE privilege.

-- ============================================================
-- 4. CREATE INVITATION RPC
-- ============================================================

create or replace function public.create_organization_invitation(
    p_organization_id uuid,
    p_email text,
    p_role text
)
returns table (
    invitation_id uuid,
    organization_id uuid,
    invitee_email text,
    invited_role text,
    status text,
    created_at timestamptz,
    expires_at timestamptz
)
language plpgsql
security definer
set search_path = pg_catalog, public, private, auth
as $$
declare
    v_user_id uuid := (select auth.uid());
    v_email text := lower(btrim(p_email));
    v_role text := lower(btrim(p_role));
    v_id uuid;
begin
    if v_user_id is null then
        raise exception
            'Authentication required';
    end if;

    if not private.is_org_admin(
        p_organization_id
    ) then
        raise exception
            'Organization administration access required';
    end if;

    if (
        v_email is null
        or char_length(v_email) < 3
        or char_length(v_email) > 320
        or position('@' in v_email) <= 1
    ) then
        raise exception
            'A valid invitation email is required';
    end if;

    if v_role not in (
        'admin',
        'member',
        'viewer'
    ) then
        raise exception
            'Invitation role must be admin, member, or viewer';
    end if;

    if exists (
        select 1
        from auth.users u
        join public.organization_members m
          on m.user_id = u.id
        where lower(btrim(u.email)) = v_email
          and m.organization_id =
              p_organization_id
    ) then
        raise exception
            'User is already a member of this organization';
    end if;

    insert into public.organization_invitations (
        organization_id,
        invitee_email,
        invited_role,
        created_by
    )
    values (
        p_organization_id,
        v_email,
        v_role,
        v_user_id
    )
    returning id into v_id;

    return query
    select
        i.id,
        i.organization_id,
        i.invitee_email,
        i.invited_role,
        i.status,
        i.created_at,
        i.expires_at
    from public.organization_invitations i
    where i.id = v_id;
end;
$$;

revoke all on function public.create_organization_invitation(
    uuid,
    text,
    text
)
from public, anon, authenticated;

grant execute on function public.create_organization_invitation(
    uuid,
    text,
    text
)
to authenticated;

-- ============================================================
-- 5. LIST ORGANIZATION TEAM RPC
-- ============================================================

create or replace function public.list_organization_team(
    p_organization_id uuid
)
returns table (
    user_id uuid,
    display_name text,
    email text,
    role text,
    joined_at timestamptz
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public, private, auth
as $$
begin
    if (select auth.uid()) is null then
        raise exception
            'Authentication required';
    end if;

    if not private.is_org_admin(
        p_organization_id
    ) then
        raise exception
            'Organization administration access required';
    end if;

    return query
    select
        m.user_id,
        coalesce(
            p.display_name,
            split_part(u.email, '@', 1)
        ) as display_name,
        lower(btrim(u.email)) as email,
        m.role,
        m.created_at
    from public.organization_members m
    join auth.users u
      on u.id = m.user_id
    left join public.profiles p
      on p.id = m.user_id
    where m.organization_id =
        p_organization_id
    order by
        case m.role
            when 'owner' then 1
            when 'admin' then 2
            when 'member' then 3
            when 'viewer' then 4
            else 5
        end,
        m.created_at asc;
end;
$$;

revoke all on function public.list_organization_team(uuid)
    from public, anon, authenticated;

grant execute on function public.list_organization_team(uuid)
    to authenticated;

-- ============================================================
-- 6. LIST ORGANIZATION INVITATIONS RPC
-- ============================================================

create or replace function public.list_organization_invitations(
    p_organization_id uuid
)
returns table (
    invitation_id uuid,
    invitee_email text,
    invited_role text,
    status text,
    created_at timestamptz,
    expires_at timestamptz,
    expired boolean
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public, private
as $$
begin
    if (select auth.uid()) is null then
        raise exception
            'Authentication required';
    end if;

    if not private.is_org_admin(
        p_organization_id
    ) then
        raise exception
            'Organization administration access required';
    end if;

    return query
    select
        i.id,
        i.invitee_email,
        i.invited_role,
        i.status,
        i.created_at,
        i.expires_at,
        (
            i.status = 'pending'
            and i.expires_at <= now()
        ) as expired
    from public.organization_invitations i
    where i.organization_id =
        p_organization_id
    order by i.created_at desc;
end;
$$;

revoke all on function public.list_organization_invitations(uuid)
    from public, anon, authenticated;

grant execute on function public.list_organization_invitations(uuid)
    to authenticated;

-- ============================================================
-- 7. LIST MY PENDING INVITATIONS RPC
-- ============================================================

create or replace function public.list_my_pending_invitations()
returns table (
    invitation_id uuid,
    organization_id uuid,
    organization_name text,
    invited_role text,
    created_at timestamptz,
    expires_at timestamptz
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public, private
as $$
declare
    v_email text;
begin
    if (select auth.uid()) is null then
        raise exception
            'Authentication required';
    end if;

    v_email := private.current_user_email();

    if v_email is null then
        return;
    end if;

    return query
    select
        i.id,
        i.organization_id,
        o.name,
        i.invited_role,
        i.created_at,
        i.expires_at
    from public.organization_invitations i
    join public.organizations o
      on o.id = i.organization_id
    where i.invitee_email = v_email
      and i.status = 'pending'
      and i.expires_at > now()
    order by i.created_at desc;
end;
$$;

revoke all on function public.list_my_pending_invitations()
    from public, anon, authenticated;

grant execute on function public.list_my_pending_invitations()
    to authenticated;

-- ============================================================
-- 8. ACCEPT INVITATION RPC
-- ============================================================

create or replace function public.accept_organization_invitation(
    p_invitation_id uuid
)
returns table (
    organization_id uuid,
    member_role text
)
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
declare
    v_user_id uuid := (select auth.uid());
    v_email text;
    v_invitation public.organization_invitations%rowtype;
begin
    if v_user_id is null then
        raise exception
            'Authentication required';
    end if;

    v_email := private.current_user_email();

    select *
    into v_invitation
    from public.organization_invitations i
    where i.id = p_invitation_id
    for update;

    if not found then
        raise exception
            'Invitation not found';
    end if;

    if v_invitation.status <> 'pending' then
        raise exception
            'Invitation is no longer pending';
    end if;

    if v_invitation.expires_at <= now() then
        raise exception
            'Invitation has expired';
    end if;

    if v_email is null
       or v_email <> v_invitation.invitee_email then
        raise exception
            'Invitation does not match authenticated account';
    end if;

    -- Current frontend resolves one organization membership.
    -- Keep that contract until multi-organization support exists.
    if exists (
        select 1
        from public.organization_members m
        where m.user_id = v_user_id
    ) then
        raise exception
            'Account already belongs to an organization';
    end if;

    insert into public.organization_members (
        organization_id,
        user_id,
        role,
        created_by
    )
    values (
        v_invitation.organization_id,
        v_user_id,
        v_invitation.invited_role,
        v_invitation.created_by
    );

    update public.organization_invitations
    set
        status = 'accepted',
        accepted_by = v_user_id,
        accepted_at = now()
    where id = v_invitation.id;

    return query
    select
        v_invitation.organization_id,
        v_invitation.invited_role;
end;
$$;

revoke all on function public.accept_organization_invitation(uuid)
    from public, anon, authenticated;

grant execute on function public.accept_organization_invitation(uuid)
    to authenticated;

-- ============================================================
-- 9. REVOKE PENDING INVITATION RPC
-- ============================================================

create or replace function public.revoke_organization_invitation(
    p_invitation_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
declare
    v_organization_id uuid;
begin
    if (select auth.uid()) is null then
        raise exception
            'Authentication required';
    end if;

    select i.organization_id
    into v_organization_id
    from public.organization_invitations i
    where i.id = p_invitation_id
      and i.status = 'pending'
    for update;

    if not found then
        raise exception
            'Pending invitation not found';
    end if;

    if not private.is_org_admin(
        v_organization_id
    ) then
        raise exception
            'Organization administration access required';
    end if;

    update public.organization_invitations
    set
        status = 'revoked',
        revoked_at = now()
    where id = p_invitation_id;

    return true;
end;
$$;

revoke all on function public.revoke_organization_invitation(uuid)
    from public, anon, authenticated;

grant execute on function public.revoke_organization_invitation(uuid)
    to authenticated;

-- ============================================================
-- 10. UPDATE MEMBER ROLE RPC
-- ============================================================

create or replace function public.update_organization_member_role(
    p_organization_id uuid,
    p_user_id uuid,
    p_role text
)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
declare
    v_actor_id uuid := (select auth.uid());
    v_actor_role text;
    v_target_role text;
    v_next_role text := lower(btrim(p_role));
    v_owner_count integer;
begin
    if v_actor_id is null then
        raise exception
            'Authentication required';
    end if;

    select m.role
    into v_actor_role
    from public.organization_members m
    where m.organization_id = p_organization_id
      and m.user_id = v_actor_id;

    if not found
       or v_actor_role not in ('owner', 'admin') then
        raise exception
            'Organization administration access required';
    end if;

    select m.role
    into v_target_role
    from public.organization_members m
    where m.organization_id = p_organization_id
      and m.user_id = p_user_id
    for update;

    if not found then
        raise exception
            'Organization member not found';
    end if;

    if v_next_role not in (
        'owner',
        'admin',
        'member',
        'viewer'
    ) then
        raise exception
            'Invalid organization role';
    end if;

    if v_actor_role = 'admin' then
        if v_target_role not in (
            'member',
            'viewer'
        ) then
            raise exception
                'Admin cannot modify Owner or Admin roles';
        end if;

        if v_next_role not in (
            'member',
            'viewer'
        ) then
            raise exception
                'Admin may assign only Member or Viewer roles';
        end if;
    end if;

    if (
        v_target_role = 'owner'
        and v_next_role <> 'owner'
    ) then
        select count(*)
        into v_owner_count
        from public.organization_members m
        where m.organization_id =
            p_organization_id
          and m.role = 'owner';

        if v_owner_count <= 1 then
            raise exception
                'The last Owner cannot be demoted';
        end if;
    end if;

    update public.organization_members
    set role = v_next_role
    where organization_id =
        p_organization_id
      and user_id = p_user_id;

    return v_next_role;
end;
$$;

revoke all on function public.update_organization_member_role(
    uuid,
    uuid,
    text
)
from public, anon, authenticated;

grant execute on function public.update_organization_member_role(
    uuid,
    uuid,
    text
)
to authenticated;

-- ============================================================
-- 11. REMOVE MEMBER RPC
-- ============================================================

create or replace function public.remove_organization_member(
    p_organization_id uuid,
    p_user_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
declare
    v_actor_id uuid := (select auth.uid());
    v_actor_role text;
    v_target_role text;
    v_owner_count integer;
begin
    if v_actor_id is null then
        raise exception
            'Authentication required';
    end if;

    select m.role
    into v_actor_role
    from public.organization_members m
    where m.organization_id = p_organization_id
      and m.user_id = v_actor_id;

    if not found
       or v_actor_role not in ('owner', 'admin') then
        raise exception
            'Organization administration access required';
    end if;

    select m.role
    into v_target_role
    from public.organization_members m
    where m.organization_id = p_organization_id
      and m.user_id = p_user_id
    for update;

    if not found then
        raise exception
            'Organization member not found';
    end if;

    if v_actor_role = 'admin'
       and v_target_role in ('owner', 'admin') then
        raise exception
            'Admin cannot remove Owner or Admin members';
    end if;

    if v_target_role = 'owner' then
        select count(*)
        into v_owner_count
        from public.organization_members m
        where m.organization_id =
            p_organization_id
          and m.role = 'owner';

        if v_owner_count <= 1 then
            raise exception
                'The last Owner cannot be removed';
        end if;
    end if;

    delete from public.organization_members
    where organization_id =
        p_organization_id
      and user_id = p_user_id;

    return true;
end;
$$;

revoke all on function public.remove_organization_member(
    uuid,
    uuid
)
from public, anon, authenticated;

grant execute on function public.remove_organization_member(
    uuid,
    uuid
)
to authenticated;

-- ============================================================
-- 12. SECURITY ASSERTIONS
-- ============================================================

do $$
declare
    invitation_rls boolean;
begin
    select c.relrowsecurity
    into invitation_rls
    from pg_class c
    join pg_namespace n
      on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname =
          'organization_invitations';

    if invitation_rls is not true then
        raise exception
            'INVITATION RLS ASSERTION FAILED';
    end if;

    if has_table_privilege(
        'authenticated',
        'public.organization_invitations',
        'SELECT'
    ) then
        raise exception
            'DIRECT INVITATION SELECT MUST REMAIN BLOCKED';
    end if;

    if has_table_privilege(
        'authenticated',
        'public.organization_invitations',
        'INSERT'
    ) then
        raise exception
            'DIRECT INVITATION INSERT MUST REMAIN BLOCKED';
    end if;

    if has_table_privilege(
        'authenticated',
        'public.organization_invitations',
        'UPDATE'
    ) then
        raise exception
            'DIRECT INVITATION UPDATE MUST REMAIN BLOCKED';
    end if;

    if has_table_privilege(
        'authenticated',
        'public.organization_invitations',
        'DELETE'
    ) then
        raise exception
            'DIRECT INVITATION DELETE MUST REMAIN BLOCKED';
    end if;

    if has_table_privilege(
        'authenticated',
        'public.organization_members',
        'INSERT'
    ) then
        raise exception
            'DIRECT MEMBERSHIP INSERT REGRESSION';
    end if;

    if has_table_privilege(
        'authenticated',
        'public.organization_members',
        'UPDATE'
    ) then
        raise exception
            'DIRECT MEMBERSHIP UPDATE REGRESSION';
    end if;

    if has_table_privilege(
        'authenticated',
        'public.organization_members',
        'DELETE'
    ) then
        raise exception
            'DIRECT MEMBERSHIP DELETE REGRESSION';
    end if;

    if has_function_privilege(
        'anon',
        'public.accept_organization_invitation(uuid)',
        'EXECUTE'
    ) then
        raise exception
            'ANON INVITATION ACCEPT MUST REMAIN BLOCKED';
    end if;

    if not has_function_privilege(
        'authenticated',
        'public.create_organization_invitation(uuid,text,text)',
        'EXECUTE'
    ) then
        raise exception
            'INVITATION CREATE RPC NOT AVAILABLE';
    end if;

    if not has_function_privilege(
        'authenticated',
        'public.list_organization_team(uuid)',
        'EXECUTE'
    ) then
        raise exception
            'TEAM LIST RPC NOT AVAILABLE';
    end if;

    if not has_function_privilege(
        'authenticated',
        'public.list_organization_invitations(uuid)',
        'EXECUTE'
    ) then
        raise exception
            'INVITATION LIST RPC NOT AVAILABLE';
    end if;

    if not has_function_privilege(
        'authenticated',
        'public.list_my_pending_invitations()',
        'EXECUTE'
    ) then
        raise exception
            'MY INVITATIONS RPC NOT AVAILABLE';
    end if;

    if not has_function_privilege(
        'authenticated',
        'public.accept_organization_invitation(uuid)',
        'EXECUTE'
    ) then
        raise exception
            'INVITATION ACCEPT RPC NOT AVAILABLE';
    end if;

    if not has_function_privilege(
        'authenticated',
        'public.update_organization_member_role(uuid,uuid,text)',
        'EXECUTE'
    ) then
        raise exception
            'ROLE UPDATE RPC NOT AVAILABLE';
    end if;

    if not has_function_privilege(
        'authenticated',
        'public.remove_organization_member(uuid,uuid)',
        'EXECUTE'
    ) then
        raise exception
            'MEMBER REMOVE RPC NOT AVAILABLE';
    end if;
end;
$$;

-- ============================================================
-- 13. VERIFICATION RESULT
-- ============================================================

select
    (
        select c.relrowsecurity
        from pg_class c
        join pg_namespace n
          on n.oid = c.relnamespace
        where n.nspname = 'public'
          and c.relname =
              'organization_invitations'
    ) as invitation_rls,

    not has_table_privilege(
        'authenticated',
        'public.organization_invitations',
        'SELECT'
    ) as direct_invite_select_blocked,

    not has_table_privilege(
        'authenticated',
        'public.organization_invitations',
        'INSERT'
    ) as direct_invite_insert_blocked,

    not has_table_privilege(
        'authenticated',
        'public.organization_members',
        'INSERT'
    ) as direct_member_insert_blocked,

    not has_table_privilege(
        'authenticated',
        'public.organization_members',
        'UPDATE'
    ) as direct_member_update_blocked,

    not has_table_privilege(
        'authenticated',
        'public.organization_members',
        'DELETE'
    ) as direct_member_delete_blocked,

    has_function_privilege(
        'authenticated',
        'public.create_organization_invitation(uuid,text,text)',
        'EXECUTE'
    ) as invite_create_ready,

    has_function_privilege(
        'authenticated',
        'public.list_organization_team(uuid)',
        'EXECUTE'
    ) as team_list_ready,

    has_function_privilege(
        'authenticated',
        'public.list_organization_invitations(uuid)',
        'EXECUTE'
    ) as invite_list_ready,

    has_function_privilege(
        'authenticated',
        'public.list_my_pending_invitations()',
        'EXECUTE'
    ) as my_invites_ready,

    has_function_privilege(
        'authenticated',
        'public.accept_organization_invitation(uuid)',
        'EXECUTE'
    ) as invite_accept_ready,

    has_function_privilege(
        'authenticated',
        'public.update_organization_member_role(uuid,uuid,text)',
        'EXECUTE'
    ) as role_update_ready,

    has_function_privilege(
        'authenticated',
        'public.remove_organization_member(uuid,uuid)',
        'EXECUTE'
    ) as member_remove_ready;
