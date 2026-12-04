begin;

alter table public.festival_registrations drop constraint if exists festival_registrations_grade_check;
alter table public.festival_registrations add constraint festival_registration_grade_valid
  check (grade is null or grade ~ '^([1-9]|1[012])$' or grade='University');
alter table public.festival_registrations add column registration_number text unique;
create sequence public.festival_registration_serial minvalue 1 maxvalue 99999999;

-- The sequence is consumed by a trigger owned by the migration owner. Clients
-- never receive sequence permissions; numbers are immutable after insertion.
create function public.assign_festival_registration_number() returns trigger
language plpgsql security definer set search_path='' as $$
declare serial_value bigint; category_code text; class_code text;
begin
  if new.registration_number is not null then raise exception 'registration_number_is_generated'; end if;
  serial_value := nextval('public.festival_registration_serial'::regclass);
  category_code := case new.category when 'Primary' then 'P' when 'Junior' then 'J'
    when 'Secondary' then 'SE' when 'Senior' then 'S' else 'N' end;
  class_code := case when new.grade='University' then 'UNI'
    when new.grade ~ '^([1-9]|1[012])$' then 'C'||lpad(new.grade,2,'0') else 'UNK' end;
  new.registration_number := category_code||class_code||case when nullif(new.team_name,'') is not null then 'T' else 'S' end||lpad(serial_value::text,8,'0');
  return new;
end $$;
create trigger festival_registration_number_insert before insert on public.festival_registrations
  for each row execute function public.assign_festival_registration_number();
-- The legacy leader RPC inserts before the roster RPC writes class/category.
-- Complete that first insertion using its already allocated serial.
create function public.complete_leader_registration_number() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if old.submission_hash is null and new.submission_hash is not null and old.grade is null then
    new.registration_number :=
      (case new.category when 'Primary' then 'P' when 'Junior' then 'J' when 'Secondary' then 'SE' when 'Senior' then 'S' else 'N' end)||
      (case when new.grade='University' then 'UNI' when new.grade ~ '^([1-9]|1[012])$' then 'C'||lpad(new.grade,2,'0') else 'UNK' end)||
      (case when nullif(new.team_name,'') is not null then 'T' else 'S' end)||right(old.registration_number,8);
  elsif old.registration_number is not null and new.registration_number is distinct from old.registration_number then
    raise exception 'registration_number_is_immutable';
  end if;
  return new;
end $$;
create trigger festival_registration_number_update before update on public.festival_registrations
  for each row execute function public.complete_leader_registration_number();

-- Existing rows retain their UUIDs, class and category exactly as recorded.
-- UNK means the class was not recorded; N means no recognized category.
with legacy as (select id,row_number() over(order by created_at,id) as serial
  from public.festival_registrations where registration_number is null)
update public.festival_registrations r set registration_number=
  (case r.category when 'Primary' then 'P' when 'Junior' then 'J' when 'Secondary' then 'SE' when 'Senior' then 'S' else 'N' end)||
  (case when r.grade='University' then 'UNI' when r.grade ~ '^([1-9]|1[012])$' then 'C'||lpad(r.grade,2,'0') else 'UNK' end)||
  (case when nullif(r.team_name,'') is not null then 'T' else 'S' end)||lpad(legacy.serial::text,8,'0')
from legacy where r.id=legacy.id;
select setval('public.festival_registration_serial',
  greatest(1,(select count(*) from public.festival_registrations)),
  (select count(*)>0 from public.festival_registrations));
alter table public.festival_registrations alter column registration_number set not null;
grant select (registration_number) on public.festival_registrations to authenticated;

create function public.festival_registration_number(p_id uuid) returns text
language sql security definer set search_path='' as $$
  select registration_number from public.festival_registrations where id=p_id
$$;
revoke all on function public.festival_registration_number(uuid) from public,anon,authenticated;
grant execute on function public.festival_registration_number(uuid) to service_role;

create function public.festival_registration_roster_numbers(p_id uuid) returns jsonb
language sql security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('name',participant_name,'number',registration_number)
    order by case when id=p_id then 0 else 1 end,created_at,id),'[]'::jsonb)
  from public.festival_registrations where id=p_id or group_id=p_id
$$;
revoke all on function public.festival_registration_roster_numbers(uuid) from public,anon,authenticated;
grant execute on function public.festival_registration_roster_numbers(uuid) to service_role;

-- Replace the trusted roster function without changing its signature, UUID
-- receipt, idempotency key, rate limiter or existing publication checks.
create or replace function public.register_festival_roster(p_festival text,p_segment text,p_team text,
  p_request uuid,p_rate_key text,p_members jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  fest public.festivals%rowtype; rules jsonb; leader jsonb := p_members->0;
  member jsonb; receipt uuid; saved_hash text; matched_categories integer;
  fingerprint text := encode(sha256(convert_to(jsonb_build_array(p_festival,p_segment,p_team,p_members)::text,'UTF8')),'hex');
  n integer := jsonb_array_length(p_members);
begin
  perform pg_advisory_xact_lock(hashtextextended(p_request::text,0));
  select id,submission_hash into receipt,saved_hash from public.festival_registrations where request_id=p_request;
  if found then
    if saved_hash=fingerprint then return receipt; end if;
    raise exception 'retry_changed';
  end if;
  select * into fest from public.festivals where slug=p_festival for share;
  select s into rules from jsonb_array_elements(fest.data->'segments') s where s->>'slug'=p_segment;
  if coalesce(rules->>'registrationMode','') not in ('individual','team') then raise exception 'registration_unavailable'; end if;
  if jsonb_typeof(rules->'eligibleClasses')<>'array' or jsonb_array_length(rules->'eligibleClasses')=0 or
    jsonb_typeof(rules->'categoryRules')<>'array' then raise exception 'invalid_eligibility'; end if;
  if n is null or n not between 1 and 100 or
    (rules->>'registrationMode'='individual' and (n<>1 or p_team<>'')) or
    (rules->>'registrationMode'='team' and (length(trim(p_team)) not between 1 and 100 or
      not coalesce((rules->>'minMembers')::int between 1 and (rules->>'maxMembers')::int
      and (rules->>'maxMembers')::int<=100 and n between (rules->>'minMembers')::int and (rules->>'maxMembers')::int,false)))
    then raise exception 'invalid_roster'; end if;
  for member in select value from jsonb_array_elements(p_members) loop
    if coalesce(member->>'grade','') not in ('1','2','3','4','5','6','7','8','9','10','11','12','University') or
      not (rules->'eligibleClasses' ? (member->>'grade')) or
      (rules->>'registrationMode'='team' and rules->>'sameInstitution'='true' and lower(member->>'institution')<>lower(leader->>'institution')) or
      (rules->>'registrationMode'='team' and coalesce(rules->>'allowMixedClasses','false')<>'true' and
        (member->>'grade'<>leader->>'grade' or member->>'category'<>leader->>'category'))
      then raise exception 'invalid_eligibility'; end if;
    select count(*) into matched_categories from jsonb_array_elements(rules->'categoryRules') c
      where c->>'name'=member->>'category' and c->'classes' ? (member->>'grade');
    if (jsonb_array_length(rules->'categoryRules')=0 and coalesce(member->>'category','')<>'') or
      (jsonb_array_length(rules->'categoryRules')>0 and matched_categories<>1) then raise exception 'invalid_eligibility'; end if;
  end loop;
  receipt := public.register_festival_participant_v2(p_festival,p_segment,leader->>'name',leader->>'institution',
    leader->>'identity',p_request,p_rate_key,leader->>'person',p_team);
  if receipt is null then raise exception 'duplicate_member'; end if;
  update public.festival_registrations set submission_hash=fingerprint,grade=leader->>'grade',
    category=coalesce(leader->>'category',''),contact_email=nullif(leader->>'email',''),
    group_id=case when rules->>'registrationMode'='team' then receipt end where id=receipt;
  insert into public.festival_registrations(festival_id,segment_slug,category,participant_name,institution,
    identity_key,request_id,source,participant_key,team_name,group_id,grade,contact_email)
  select fest.id,p_segment,coalesce(m->>'category',''),m->>'name',m->>'institution',m->>'identity',
    gen_random_uuid(),'online',m->>'person',p_team,receipt,m->>'grade',nullif(m->>'email','')
    from jsonb_array_elements(p_members) with ordinality as members(m,pos) where pos>1;
  return receipt;
exception when unique_violation then raise exception 'duplicate_member';
end $$;

-- Manual entries use the same saved segment eligibility and category rules.
create function public.transcribe_festival_registration_v2(p_festival uuid,p_segment text,p_name text,
  p_institution text,p_team text,p_sheet text,p_serial integer,p_confirm boolean,p_grade text,p_category text)
returns uuid language plpgsql security definer set search_path='' as $$
declare rules jsonb; new_id uuid := gen_random_uuid(); matched_categories integer;
begin
  if coalesce(public.current_admin_role()::text,'') not in ('editor','super_admin') then raise insufficient_privilege; end if;
  if p_sheet is null or p_serial is null then raise exception 'paper_reference_required'; end if;
  perform 1 from public.festivals where id=p_festival for update;
  select s into rules from public.festivals f cross join lateral jsonb_array_elements(f.data->'segments') s
    where f.id=p_festival and s->>'slug'=p_segment;
  if rules is null then raise exception 'invalid_segment'; end if;
  if coalesce(p_grade,'') not in ('1','2','3','4','5','6','7','8','9','10','11','12','University') or
    not coalesce(rules->'eligibleClasses' ? p_grade,false) then raise exception 'invalid_eligibility'; end if;
  select count(*) into matched_categories from jsonb_array_elements(coalesce(rules->'categoryRules','[]'::jsonb)) c
    where c->>'name'=p_category and c->'classes' ? p_grade;
  if (jsonb_array_length(coalesce(rules->'categoryRules','[]'::jsonb))=0 and coalesce(p_category,'')<>'') or
    (jsonb_array_length(coalesce(rules->'categoryRules','[]'::jsonb))>0 and matched_categories<>1)
    then raise exception 'invalid_eligibility'; end if;
  if exists(select 1 from public.festival_registrations where festival_id=p_festival and sheet_reference=p_sheet and sheet_serial=p_serial)
    then raise exception 'paper_row_used'; end if;
  if not coalesce(p_confirm,false) and exists(select 1 from public.festival_registrations
    where festival_id=p_festival and segment_slug=p_segment
      and lower(regexp_replace(trim(participant_name),'[[:space:]]+',' ','g'))=lower(regexp_replace(trim(p_name),'[[:space:]]+',' ','g'))
      and lower(regexp_replace(trim(institution),'[[:space:]]+',' ','g'))=lower(regexp_replace(trim(p_institution),'[[:space:]]+',' ','g')))
    then raise exception 'possible_duplicate'; end if;
  insert into public.festival_registrations(id,festival_id,segment_slug,category,participant_name,
    institution,team_name,request_id,identity_key,source,sheet_reference,sheet_serial,recorded_by,grade)
    values(new_id,p_festival,p_segment,coalesce(p_category,''),trim(p_name),trim(p_institution),trim(p_team),
      gen_random_uuid(),encode(sha256(convert_to(new_id::text,'UTF8')),'hex'),'on_spot',p_sheet,p_serial,auth.uid(),p_grade);
  return new_id;
end $$;
revoke all on function public.transcribe_festival_registration_v2(uuid,text,text,text,text,text,integer,boolean,text,text) from public,anon,service_role,authenticated;
grant execute on function public.transcribe_festival_registration_v2(uuid,text,text,text,text,text,integer,boolean,text,text) to authenticated;
commit;
