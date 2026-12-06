begin;

-- Existing normalized result rows were already public with their festival.
-- Keep those rows published; new rows can be saved as private drafts.
alter table public.festival_results
  add column segment_slug text not null default '',
  add column category text not null default '',
  add column grade text not null default '',
  add column result_type text not null default 'individual' check (result_type in ('individual','team')),
  add column is_tie boolean not null default false,
  add column status public.publication_status not null default 'published';

update public.festival_results r set segment_slug=coalesce(
  (select s->>'segmentSlug' from public.festivals f
   cross join lateral jsonb_array_elements(coalesce(f.data->'results','[]'::jsonb)) with ordinality as item(s,n)
   where f.id=r.festival_id and n=r.sort_order+1 and s ? 'segmentSlug' limit 1),
  (select s.slug from public.festival_segments s where s.id=r.segment_id),
  (select s.slug from public.festival_segments s where s.festival_id=r.festival_id and lower(s.title)=lower(
    (select item->>'segment' from public.festivals f
     cross join lateral jsonb_array_elements(coalesce(f.data->'results','[]'::jsonb)) with ordinality as rows(item,n)
     where f.id=r.festival_id and n=r.sort_order+1 limit 1)) limit 1),'');

-- A previously published archived festival remains addressable by its URL.
-- Archived drafts have no publication timestamp and stay private.
update public.festivals f set published_at=history.published_at
from (select entity_id::uuid as festival_id,
  max(coalesce(nullif(before_data->>'published_at','')::timestamptz,
               nullif(after_data->>'published_at','')::timestamptz)) as published_at
  from public.audit_logs where entity_type='festivals' and
    (before_data->>'status'='published' or after_data->>'status'='published')
    and entity_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' group by entity_id) history
where f.id=history.festival_id and f.status='archived' and f.published_at is null;

drop policy if exists festivals_public_read on public.festivals;
create policy festivals_public_read on public.festivals for select to anon using (
  published_at<=now() and status in ('published','archived'));
drop policy if exists festival_results_public_read on public.festival_results;
create policy festival_results_public_read on public.festival_results for select to anon using (
  status='published' and exists(select 1 from public.festivals f where f.id=festival_id
    and f.status in ('published','archived') and f.published_at<=now()));

grant select (segment_slug,category,grade,result_type,is_tie,status) on public.festival_results to anon,authenticated;
grant insert (segment_slug,category,grade,result_type,is_tie,status),
  update (segment_slug,category,grade,result_type,is_tie,status)
  on public.festival_results to authenticated;

-- Direct registration URLs must also respect completion; handwritten admin
-- transcriptions of historical attendance remain possible.
create function public.reject_completed_festival_online_registration() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.source='online' and exists(select 1 from public.festivals f where f.id=new.festival_id
    and f.data->>'status'='completed') then raise exception 'registration_unavailable'; end if;
  return new;
end $$;
create trigger reject_completed_festival_online_registration before insert on public.festival_registrations
  for each row execute function public.reject_completed_festival_online_registration();
commit;
