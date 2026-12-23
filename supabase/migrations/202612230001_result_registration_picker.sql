begin;

-- Page registration groups after matching the whole eligible set. The leader
-- UUID, never a shared entry-type label, identifies an individual selection.
create function public.find_result_registrations_page(f uuid, s text, q text, page_offset integer, page_size integer)
returns table(id uuid, number text, team text, roster jsonb)
language sql stable security invoker set search_path='' as $$
  with matches as (
    select distinct coalesce(r.group_id,r.id) as leader
    from public.festival_registrations r
    where public.current_admin_role() in ('editor','super_admin')
      and r.festival_id=f and r.segment_slug=s
      and strpos(lower(concat_ws(' ',r.registration_number,r.participant_name,r.team_name,r.institution)),lower(trim(q)))>0
  )
  select l.id,l.registration_number,l.team_name,
    jsonb_agg(jsonb_build_object('name',m.participant_name,'institution',m.institution,'grade',m.grade,'category',m.category)
      order by (m.id=l.id) desc,m.registration_number)
  from matches
  join public.festival_registrations l on l.id=matches.leader
  join public.festival_registrations m on coalesce(m.group_id,m.id)=l.id
  where m.festival_id=f and m.segment_slug=s
  group by l.id,l.registration_number,l.team_name
  having bool_and(m.status='registered' and m.email_verification_state='verified')
  order by l.registration_number,l.id
  limit least(greatest(page_size,1),51) offset greatest(page_offset,0);
$$;
revoke all on function public.find_result_registrations_page(uuid,text,text,integer,integer) from public,anon;
grant execute on function public.find_result_registrations_page(uuid,text,text,integer,integer) to authenticated;

commit;
