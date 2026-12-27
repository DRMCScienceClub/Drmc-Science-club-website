-- A single public boolean controls the maintenance interstitial. Existing
-- site_settings admin policies continue to restrict writes to editors and
-- super admins (executive admins inherit editor access in application auth).
begin;

insert into public.site_settings (key, value, description)
values (
  'maintenance_mode',
  '{"enabled":false}'::jsonb,
  'Temporarily show the public maintenance page.'
)
on conflict (key) do nothing;

drop policy if exists maintenance_mode_public_read on public.site_settings;
create policy maintenance_mode_public_read on public.site_settings
  for select to anon using (key = 'maintenance_mode');

-- The application treats executive_admin as inheriting editor permissions.
-- Scope that inherited access to this single setting rather than broadening
-- the existing site_settings write policy for other keys.
drop policy if exists maintenance_mode_executive_admin_write on public.site_settings;
create policy maintenance_mode_executive_admin_write on public.site_settings
  for all to authenticated
  using (key = 'maintenance_mode' and public.current_admin_role() = 'executive_admin')
  with check (key = 'maintenance_mode' and public.current_admin_role() = 'executive_admin');

commit;
