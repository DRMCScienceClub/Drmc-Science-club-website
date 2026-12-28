begin;

-- Combined Olympiad choices belong to one participant registration row.
-- Existing rows receive an empty selection and remain unchanged.
alter table public.festival_registrations
  add column if not exists selected_olympiads jsonb not null default '[]'::jsonb;
alter table public.festival_registrations
  add constraint festival_registration_selected_olympiads_array
  check (jsonb_typeof(selected_olympiads)='array');
grant select (selected_olympiads) on public.festival_registrations to authenticated;

create or replace function public.register_festival_roster(p_festival text,p_segment text,p_team text,
  p_request uuid,p_rate_key text,p_members jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare segment jsonb; member jsonb; expected text; project text; kind text;
  receipt uuid; position integer:=0; changed integer; leader_category text;
  selected jsonb; event_name text; event_row jsonb;
begin
  if jsonb_typeof(p_members)<>'array' or jsonb_array_length(p_members) not between 1 and 100 then raise exception 'invalid_roster'; end if;
  select s into segment from public.festivals f cross join lateral jsonb_array_elements(coalesce(f.data->'segments','[]'::jsonb)) s
    where f.slug=p_festival and s->>'slug'=p_segment limit 1;
  if segment is null then raise exception 'registration_unavailable'; end if;
  if segment->>'olympiadSection'='true' and segment->>'olympiadPublished'<>'true' then raise exception 'registration_unavailable'; end if;
  kind:=coalesce(segment->>'registrationKind','standard');
  for member in select value from jsonb_array_elements(p_members) loop
    expected:=public.club_category_for_class(member->>'grade');
    if expected is null or not public.club_registration_category_allowed(member->>'category',member->>'grade',segment) then raise exception 'invalid_eligibility'; end if;
    if leader_category is null then leader_category:=expected;
    elsif kind='project-display' and expected<>leader_category then raise exception 'invalid_eligibility'; end if;
    project:=nullif(btrim(coalesce(member->>'projectType','')),'');
    if kind='project-display' and expected in ('Secondary','Senior') then
      if project is null or project not in ('Mechanical','Non-mechanical','IT') then raise exception 'invalid_project_type'; end if;
    elsif project is not null then raise exception 'invalid_project_type'; end if;
    selected:=coalesce(member->'selectedOlympiads','[]'::jsonb);
    if segment->>'olympiadSection'='true' then
      if jsonb_typeof(selected)<>'array' or jsonb_array_length(selected)<1 or jsonb_array_length(selected)>20 then raise exception 'invalid_olympiad_selection'; end if;
      if (select count(*) from jsonb_array_elements_text(selected))<>(select count(distinct value) from jsonb_array_elements_text(selected)) then raise exception 'invalid_olympiad_selection'; end if;
      for event_name in select value from jsonb_array_elements_text(selected) loop
        select value into event_row from jsonb_array_elements(coalesce(segment->'olympiadEvents','[]'::jsonb)) where value->>'name'=event_name and value->>'enabled'='true' limit 1;
        if event_row is null or not coalesce(event_row->'groups' ? expected,false) then raise exception 'invalid_olympiad_selection'; end if;
      end loop;
    elsif jsonb_typeof(selected)='array' and jsonb_array_length(selected)>0 then raise exception 'invalid_olympiad_selection'; end if;
  end loop;
  receipt:=public.register_festival_roster_before_club_rules(p_festival,p_segment,p_team,p_request,p_rate_key,p_members);
  for member in select value from jsonb_array_elements(p_members) loop
    position:=position+1; project:=nullif(btrim(coalesce(member->>'projectType','')),'');
    if position=1 then update public.festival_registrations set project_type=project,selected_olympiads=coalesce(member->'selectedOlympiads','[]'::jsonb) where id=receipt;
    else update public.festival_registrations set project_type=project,selected_olympiads=coalesce(member->'selectedOlympiads','[]'::jsonb)
      where group_id=receipt and lower(contact_email)=lower(btrim(member->>'email')); end if;
    get diagnostics changed=row_count;
    if changed<>1 then raise exception 'invalid_roster'; end if;
  end loop;
  return receipt;
end $$;
revoke all on function public.register_festival_roster(text,text,text,uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.register_festival_roster(text,text,text,uuid,text,jsonb) to service_role;

create or replace function public.festival_lookup_card(p_token_hash text,p_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare own_email text; leader_id uuid; answer jsonb;
begin
  own_email:=public.festival_lookup_email(p_token_hash);
  if own_email is null then raise insufficient_privilege; end if;
  select coalesce(group_id,id) into leader_id from public.festival_registrations
    where id=p_id and lower(contact_email)=own_email and status='registered' and email_verification_state='verified';
  if leader_id is null then return null; end if;
  if exists(select 1 from public.festival_registrations where (id=leader_id or group_id=leader_id)
    and (status<>'registered' or email_verification_state<>'verified')) then return null; end if;
  select jsonb_build_object('festival',f.title,'segment',coalesce((select s->>'title' from jsonb_array_elements(coalesce(f.data->'segments','[]'::jsonb)) s where s->>'slug'=leader.segment_slug limit 1),leader.segment_slug),
    'number',leader.registration_number,'team',leader.team_name,'status','Confirmed','venue',nullif(f.data->>'venue',''),
    'selectedOlympiads',leader.selected_olympiads,
    'schedule',(select jsonb_build_object('date',day->>'date','time',item->>'time','venue',item->>'venue') from jsonb_array_elements(coalesce(f.data->'schedule','[]'::jsonb)) day
      cross join lateral jsonb_array_elements(coalesce(day->'items','[]'::jsonb)) item where item->>'segmentSlug'=leader.segment_slug limit 1),
    'members',(select jsonb_agg(jsonb_build_object('name',m.participant_name,'institution',m.institution,'grade',m.grade,'category',m.category,'number',m.registration_number)
      order by case when m.id=leader_id then 0 else 1 end,m.created_at,m.id) from public.festival_registrations m where m.id=leader_id or m.group_id=leader_id)) into answer
  from public.festival_registrations leader join public.festivals f on f.id=leader.festival_id where leader.id=leader_id;
  return answer;
end $$;
revoke all on function public.festival_lookup_card(text,uuid) from public,anon,authenticated,service_role;
grant execute on function public.festival_lookup_card(text,uuid) to service_role;
commit;
