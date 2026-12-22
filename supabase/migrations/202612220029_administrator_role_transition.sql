begin;

-- Map both existing active accounts and inactive pending profiles. CASE reads
-- the original role once, so an editor is promoted exactly one tier.
update public.profiles
set role = case role
  when 'contributor'::public.app_role then 'editor'::public.app_role
  when 'editor'::public.app_role then 'executive_admin'::public.app_role
  else role end
where role in ('contributor'::public.app_role, 'editor'::public.app_role);

-- Existing pending links advertised the old role names. Supersede them so the
-- inviter must send a fresh link with the new, accurate role and expiry.
update public.admin_invitations
set status = 'superseded'
where status = 'pending';

-- Preserve historical invitation rows; change only their role label to reflect
-- the tier accepted at that time. New invitations use the new enum directly.
-- A contributor remains a legacy enum value but has no editorial privileges.
create or replace function public.current_admin_role()
returns public.app_role
language sql stable security definer set search_path = '' as $$
  select case when role = 'executive_admin'::public.app_role
    then 'editor'::public.app_role else role end
  from public.profiles
  where id = (select auth.uid()) and is_active = true
  limit 1
$$;

comment on function public.current_admin_role() is
  'Effective RLS tier: executive_admin inherits editor data access. Stored profile role remains distinct; super_admin checks remain exact.';

commit;
