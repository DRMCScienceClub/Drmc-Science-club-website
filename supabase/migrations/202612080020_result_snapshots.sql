begin;
alter table public.festival_results
 add column registration_id uuid references public.festival_registrations(id) on delete set null,
 add column member_ids uuid[] not null default '{}',
 add column private_note text not null default '',
 add column project text not null default '',
 add column members text[] not null default '{}',
 add column awards text[] not null default '{}',
 add column across_categories boolean not null default false,
 add column historical_missing boolean not null default false,
 add column public_note text not null default '',
 add column source_reference text not null default '';
-- Abort atomically if two different legacy sources claim the same slot.
do $$ begin
 if exists(select 1 from public.festivals f cross join lateral jsonb_array_elements(coalesce(f.data->'results','[]')) with ordinality x(j,n)
 join public.festival_results r on r.sort_order=x.n-1
 where f.id=r.festival_id and coalesce(f.data->>'resultsManaged','false')<>'true'
 and (r.recipient is distinct from coalesce(j->>'recipient','') or r.position is distinct from coalesce(j->>'position',''))) then
 raise exception 'Conflicting legacy result rows need manual review before migration';
 end if;
end $$;
-- Preserve legacy JSON-only entries and their original order. Never parse a recipient into names.
insert into public.festival_results(festival_id,segment_slug,position,recipient,institution,category,grade,result_type,status,sort_order,is_tie)
select f.id,coalesce(nullif(j->>'segmentSlug',''),(select s->>'slug' from jsonb_array_elements(f.data->'segments') s where lower(s->>'title')=lower(j->>'segment') limit 1),''),
 coalesce(j->>'position',''),coalesce(j->>'recipient',''),coalesce(j->>'institution',''),coalesce(j->>'category',''),coalesce(j->>'grade',''),
 case when j->>'resultType'='team' then 'team' else 'individual' end,case when j->>'status'='draft' then 'draft' else 'published' end::public.publication_status,n-1,coalesce((j->>'isTie')::boolean,false)
from public.festivals f cross join lateral jsonb_array_elements(coalesce(f.data->'results','[]')) with ordinality as legacy(j,n)
where coalesce(f.data->>'resultsManaged','false')<>'true' and not exists(select 1 from public.festival_results r where r.festival_id=f.id and r.sort_order=n-1);
update public.festivals set data=data||'{"results":[],"resultsManaged":true}'::jsonb where coalesce(data->>'resultsManaged','false')<>'true';
-- All existing registration links are NULL because the column is new.
create unique index result_registration_once on public.festival_results(registration_id) where registration_id is not null;
alter policy festival_results_admin_read on public.festival_results using (public.current_admin_role() in ('editor','super_admin'));
revoke select on public.festival_results from anon;
grant select (festival_id,segment_slug,position,recipient,institution,category,grade,result_type,is_tie,status,sort_order,project,members,awards,across_categories,historical_missing,public_note,source_reference) on public.festival_results to anon;
create function public.check_result_link() returns trigger language plpgsql set search_path='' as $$
begin
 if new.registration_id is not null and not exists (
 select 1 from public.festival_registrations r where r.id=new.registration_id and coalesce(r.group_id,r.id)=r.id
 and r.festival_id=new.festival_id and r.segment_slug=new.segment_slug
 and not exists(select 1 from public.festival_registrations m where (m.id=r.id or m.group_id=r.id)
 and (m.status<>'registered' or m.email_verification_state is distinct from 'verified'))
 ) then raise exception 'Registration is unavailable for this result'; end if;
 return new;
end $$;
create trigger check_result_link before insert or update of registration_id,festival_id,segment_slug on public.festival_results for each row execute function public.check_result_link();
create index result_lookup_team on public.festival_registrations(festival_id,segment_slug,(coalesce(group_id,id)));
create function public.find_result_registrations(f uuid,s text,q text) returns table(id uuid,number text,team text,roster jsonb) language sql stable security invoker set search_path='' as $$
 with matches as (select distinct coalesce(r.group_id,r.id) as leader from public.festival_registrations r
 where public.current_admin_role() in ('editor','super_admin') and r.festival_id=f and r.segment_slug=s
 and (strpos(lower(concat_ws(' ',r.registration_number,r.participant_name,r.team_name,r.institution)),lower(trim(q)))>0))
 select l.id,l.registration_number,l.team_name,jsonb_agg(jsonb_build_object('name',m.participant_name,'institution',m.institution,'grade',m.grade,'category',m.category) order by (m.id=l.id) desc,m.registration_number)
 from matches join public.festival_registrations l on l.id=matches.leader join public.festival_registrations m on coalesce(m.group_id,m.id)=l.id
 where m.festival_id=f and m.segment_slug=s group by l.id,l.registration_number,l.team_name
 having bool_and(m.status='registered' and coalesce(m.email_verification_state='verified',false))
 order by l.registration_number limit 30;
$$;
revoke all on function public.find_result_registrations(uuid,text,text) from public,anon;
grant execute on function public.find_result_registrations(uuid,text,text) to authenticated;
commit;
