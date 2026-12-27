begin;

-- Open to All is an explicit offered category covering supported classes 3–12
-- and University. Existing registration rows are not changed by this migration.
create or replace function public.club_registration_category_allowed(p_category text,p_grade text,p_segment jsonb)
returns boolean language plpgsql immutable set search_path='' as $$
declare expected text; rules jsonb;
begin
  expected:=public.club_category_for_class(p_grade);
  if expected is null or p_category is null then return false; end if;
  rules:=coalesce(p_segment->'categoryRules','[]'::jsonb);
  if jsonb_typeof(rules)='array' and jsonb_array_length(rules)>0 then
    return exists(
      select 1 from jsonb_array_elements(rules) rule
      where rule->>'name'=p_category
        and jsonb_typeof(rule->'classes')='array'
        and rule->'classes' ? p_grade
        and (p_category<>'Open to All' or p_grade not in ('1','2'))
    );
  end if;
  -- Legacy configurations retain their existing base-category behavior.
  return p_category=expected and coalesce(p_segment->'eligibleClasses' ? p_grade,false);
end $$;
revoke all on function public.club_registration_category_allowed(text,text,jsonb) from public,anon,authenticated,service_role;

create or replace function public.club_validate_new_registration() returns trigger
language plpgsql security definer set search_path='' as $$
declare segment jsonb; kind text; expected text; saved public.festival_registrations%rowtype;
begin
  select * into saved from public.festival_registrations where id=new.id;
  if not found then return null; end if;
  select s into segment from public.festivals f
    cross join lateral jsonb_array_elements(coalesce(f.data->'segments','[]'::jsonb)) s
    where f.id=saved.festival_id and s->>'slug'=saved.segment_slug limit 1;
  expected:=public.club_category_for_class(saved.grade);
  if segment is null or expected is null or
    not public.club_registration_category_allowed(saved.category,saved.grade,segment) then
    raise exception 'invalid_eligibility';
  end if;
  kind:=coalesce(segment->>'registrationKind','standard');
  if kind='project-display' and expected in ('Secondary','Senior') then
    if saved.project_type not in ('Mechanical','Non-mechanical','IT') or saved.project_type is null
      then raise exception 'invalid_project_type'; end if;
  elsif saved.project_type is not null then raise exception 'invalid_project_type'; end if;
  return null;
end $$;
revoke all on function public.club_validate_new_registration() from public,anon,authenticated,service_role;

create or replace function public.register_festival_roster(p_festival text,p_segment text,p_team text,
  p_request uuid,p_rate_key text,p_members jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare segment jsonb; member jsonb; expected text; project text; kind text;
  receipt uuid; position integer:=0; changed integer; leader_category text;
begin
  if jsonb_typeof(p_members)<>'array' or jsonb_array_length(p_members) not between 1 and 100
    then raise exception 'invalid_roster'; end if;
  select s into segment from public.festivals f
    cross join lateral jsonb_array_elements(coalesce(f.data->'segments','[]'::jsonb)) s
    where f.slug=p_festival and s->>'slug'=p_segment limit 1;
  if segment is null then raise exception 'registration_unavailable'; end if;
  kind:=coalesce(segment->>'registrationKind','standard');
  for member in select value from jsonb_array_elements(p_members) loop
    expected:=public.club_category_for_class(member->>'grade');
    if expected is null or not public.club_registration_category_allowed(member->>'category',member->>'grade',segment)
      then raise exception 'invalid_eligibility'; end if;
    if leader_category is null then leader_category:=expected;
    elsif kind='project-display' and expected<>leader_category then raise exception 'invalid_eligibility'; end if;
    project:=nullif(btrim(coalesce(member->>'projectType','')),'');
    if kind='project-display' and expected in ('Secondary','Senior') then
      if project is null or project not in ('Mechanical','Non-mechanical','IT') then raise exception 'invalid_project_type'; end if;
    elsif project is not null then raise exception 'invalid_project_type'; end if;
  end loop;
  receipt:=public.register_festival_roster_before_club_rules(p_festival,p_segment,p_team,p_request,p_rate_key,p_members);
  for member in select value from jsonb_array_elements(p_members) loop
    position:=position+1;
    project:=nullif(btrim(coalesce(member->>'projectType','')),'');
    if position=1 then
      update public.festival_registrations set project_type=project where id=receipt;
    else
      update public.festival_registrations set project_type=project
        where group_id=receipt and lower(contact_email)=lower(btrim(member->>'email'));
    end if;
    get diagnostics changed=row_count;
    if changed<>1 then raise exception 'invalid_roster'; end if;
  end loop;
  return receipt;
end $$;
revoke all on function public.register_festival_roster(text,text,text,uuid,text,jsonb)
  from public,anon,authenticated,service_role;
grant execute on function public.register_festival_roster(text,text,text,uuid,text,jsonb) to service_role;

create or replace function public.transcribe_festival_registration_club_rules(p_festival uuid,p_segment text,p_name text,
  p_institution text,p_team text,p_sheet text,p_serial integer,p_confirm boolean,p_grade text,
  p_category text,p_email text,p_phone text,p_project_type text)
returns uuid language plpgsql security definer set search_path='' as $$
declare segment jsonb; expected text; project text:=nullif(btrim(coalesce(p_project_type,'')),''); receipt uuid;
begin
  if coalesce(public.current_admin_role()::text,'') not in ('editor','super_admin') then raise insufficient_privilege; end if;
  select s into segment from public.festivals f
    cross join lateral jsonb_array_elements(coalesce(f.data->'segments','[]'::jsonb)) s
    where f.id=p_festival and s->>'slug'=p_segment limit 1;
  expected:=public.club_category_for_class(p_grade);
  if segment is null or expected is null or
    not public.club_registration_category_allowed(p_category,p_grade,segment) then raise exception 'invalid_eligibility'; end if;
  if coalesce(segment->>'registrationKind','standard')='project-display' and expected in ('Secondary','Senior') then
    if project is null or project not in ('Mechanical','Non-mechanical','IT') then raise exception 'invalid_project_type'; end if;
  elsif project is not null then raise exception 'invalid_project_type'; end if;
  receipt:=public.transcribe_festival_registration_v2(p_festival,p_segment,p_name,p_institution,p_team,
    p_sheet,p_serial,p_confirm,p_grade,p_category,p_email,p_phone);
  update public.festival_registrations set project_type=project where id=receipt;
  return receipt;
end $$;
revoke all on function public.transcribe_festival_registration_club_rules(uuid,text,text,text,text,text,integer,boolean,text,text,text,text,text)
  from public,anon,authenticated,service_role;
grant execute on function public.transcribe_festival_registration_club_rules(uuid,text,text,text,text,text,integer,boolean,text,text,text,text,text)
  to authenticated;

commit;
