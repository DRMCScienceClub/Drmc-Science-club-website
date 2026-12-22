-- Published and draft result rows are valuable records. Keep editorial
-- insert/update access, but reserve permanent row deletion for super admins.
drop policy if exists "festival_results_admin_delete" on public.festival_results;
create policy "festival_results_admin_delete" on public.festival_results
  for delete to authenticated
  using (public.current_admin_role() = 'super_admin'::public.app_role);
