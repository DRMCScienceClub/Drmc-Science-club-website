-- Active contributors can perform the same editorial work as editors.
-- Keep the stored profile role unchanged for display and account management.
-- This function returns the effective RLS permission tier; super_admin remains
-- separate, and inactive/pending accounts still return NULL.
create or replace function public.current_admin_role()
returns public.app_role
language sql stable security definer set search_path = '' as $$
  select case when role = 'contributor'::public.app_role
    then 'editor'::public.app_role else role end
  from public.profiles
  where id = (select auth.uid()) and is_active = true
  limit 1
$$;

comment on function public.current_admin_role() is
  'Effective RLS permission tier: active contributors share editor permissions; stored profiles.role remains unchanged. Inactive accounts have no tier.';
