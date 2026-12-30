begin;

-- Keep the existing numbering trigger and one row per roster member. The leader
-- owns the single card and payment. Neither secret is in the admin column grants.
alter table public.festival_registrations
  drop constraint festival_registrations_status_check,
  add constraint festival_registrations_status_check check (status in ('registered','cancelled','spot_pending')),
  drop constraint festival_registrations_email_verification_state_check,
  add constraint festival_registrations_email_verification_state_check
    check (email_verification_state in ('legacy_review','pending','verified','expired','desk')),
  add column spot_card uuid unique,
  add column desk_token uuid unique,
  add column desk_fee integer check (desk_fee between 0 and 1000000),
  add column desk_segment text,
  add column desk_confirmed_at timestamptz,
  add column desk_confirmed_by uuid references auth.users(id) on delete set null,
  add column desk_method text check (desk_method in ('cash','mobile','bank','other')),
  add column desk_payment text check (desk_payment in ('free','unpaid','paid')),
  add constraint desk_registration_source check (
    (status <> 'spot_pending' or email_verification_state='desk') and
    (email_verification_state <> 'desk' or (source='on_spot' and not is_test and email_verified_at is null
      and (status <> 'registered' or desk_confirmed_at is not null))));
grant select (desk_fee,desk_segment,desk_confirmed_at,desk_confirmed_by,desk_payment,desk_method)
  on public.festival_registrations to authenticated;

alter table public.campus_ambassador_applications
  add column desk_token uuid not null unique default gen_random_uuid(),
  add column desk_verified_at timestamptz,
  add column desk_verified_by uuid references auth.users(id) on delete set null;

-- One open desk request per address and event. Abandoned requests never
-- reserve an online place. The shared confirmed index arbitrates any race.
create unique index spot_pending_email on public.festival_registrations
  (festival_id,segment_slug,lower(contact_email)) where status='spot_pending';
drop index public.festival_active_segment_email_unique;
create unique index festival_active_segment_email_unique on public.festival_registrations
  (festival_id,segment_slug,lower(contact_email)) where status='registered'
  and email_verification_state in ('pending','verified','desk') and contact_email is not null and not is_test;
create index desk_rosters on public.festival_registrations(festival_id,created_at desc)
  where desk_fee is not null;

-- Legacy public number/contact endpoints must not expose desk submissions.
create view public.non_desk_registration_cards with (security_invoker=true) as
  select * from public.real_festival_registrations where email_verification_state <> 'desk';
revoke all on public.non_desk_registration_cards from public,anon,authenticated,service_role;
do $$
declare fn regprocedure; def text;
begin
  foreach fn in array array['public.lookup_festival_card_by_number(text,text,text)'::regprocedure,
    'public.festival_lookup_rows(text,text)'::regprocedure,
    'public.lookup_festival_cards_by_contact(text,text,text,text,integer)'::regprocedure] loop
    def:=pg_get_functiondef(fn);
    if strpos(def,'public.real_festival_registrations')=0 then raise exception 'unexpected lookup definition'; end if;
    execute replace(def,'public.real_festival_registrations','public.non_desk_registration_cards');
  end loop;
end $$;

-- Rate counters are shared across server instances. Use only server-keyed
-- addresses or the authenticated actor, never raw contact data or QR values.
create table public.desk_limits (
  subject text primary key, started timestamptz not null, hits integer not null
);
alter table public.desk_limits enable row level security;
revoke all on public.desk_limits from public,anon,authenticated,service_role;
create function public.desk_limit(k text, maximum integer) returns boolean
language plpgsql set search_path='' as $$
declare n integer;
begin
  insert into public.desk_limits as d values(k,now(),1)
  on conflict(subject) do update set
    hits=case when d.started < now()-interval '1 minute' then 1 else least(d.hits+1,maximum+1) end,
    started=case when d.started < now()-interval '1 minute' then now() else d.started end
  returning hits into n;
  if random()<0.01 then delete from public.desk_limits where started<now()-interval '1 day'; end if;
  return n<=maximum;
end $$;
revoke all on function public.desk_limit(text,integer) from public,anon,authenticated,service_role;

-- The server action validates contacts, project and Olympiad choices, builds
-- keyed identities and supplies the exact rules it validated, never client JSON.
create function public.submit_spot_registration(p_festival uuid,p_segment text,p_request uuid,
  p_team text,p_members jsonb,p_rules jsonb,p_rate text) returns text
language plpgsql security definer set search_path='' as $$
declare
  seg jsonb; mode text; fee integer; m jsonb; first_member jsonb:=p_members->0;
  n integer:=jsonb_array_length(p_members); i integer:=0; leader uuid:=gen_random_uuid();
  card uuid:=gen_random_uuid(); ca uuid:=(first_member->>'caApplicationId')::uuid;
  previous public.festival_registrations%rowtype; fingerprint text;
begin
  if not public.desk_limit('submit:'||p_rate,40) then return 'rate_limit'; end if;
  fingerprint:=encode(sha256(convert_to(jsonb_build_array(p_festival,p_segment,p_team,p_members)::text,'UTF8')),'hex');
  perform pg_advisory_xact_lock(hashtextextended(p_request::text,0));
  select * into previous from public.festival_registrations where request_id=p_request;
  if found then
    if previous.spot_card is not null and previous.submission_hash=fingerprint then return previous.spot_card; end if;
    raise exception 'retry_changed';
  end if;
  select s into seg from public.festivals f cross join lateral jsonb_array_elements(f.data->'segments') s
    where f.id=p_festival and f.status='published' and f.published_at<=now()
      and f.data->>'status' is distinct from 'completed' and s->>'slug'=p_segment for share of f;
  if seg is null or seg is distinct from p_rules or seg->'spotEnabled' is distinct from 'true'::jsonb
    then raise exception 'registration_unavailable'; end if;
  mode:=seg->>'registrationMode';
  if coalesce(mode,'') in ('','closed') then mode:=seg->>'spotMode'; end if;
  fee:=(seg->>'spotFee')::integer;
  if seg->>'olympiadSection'='true' then
    if seg->>'olympiadPublished' is distinct from 'true' or coalesce(jsonb_array_length(first_member->'selectedOlympiads'),0)=0
      then raise exception 'registration_unavailable'; end if;
    mode:='individual'; fee:=0;
  end if;
  if fee is null or mode is null or mode not in ('individual','team') or n not between 1 and 100
    or (mode='individual' and (n<>1 or p_team<>''))
    or (mode='team' and (trim(p_team)='' or not coalesce(n between (seg->>'minMembers')::int and (seg->>'maxMembers')::int,false)))
    then raise exception 'invalid_roster'; end if;
  if ca is not null and not exists(select 1 from public.campus_ambassador_applications
    where id=ca and festival_id=p_festival and status='approved' and email_verified_at is not null)
    then raise exception 'invalid_ca'; end if;
  if exists(select 1 from public.festival_registrations r where r.festival_id=p_festival
    and r.segment_slug=p_segment and not r.is_test and r.status in ('registered','spot_pending')
    and lower(r.contact_email) in (select lower(value->>'email') from jsonb_array_elements(p_members)))
    then return 'duplicate_member'; end if;
  begin
    for m in select value from jsonb_array_elements(p_members) loop
      i:=i+1;
      if (mode='team' and seg->>'sameInstitution'='true' and lower(m->>'institution')<>lower(first_member->>'institution'))
        or (coalesce(seg->>'allowMixedClasses','false')<>'true' and
          (m->>'grade'<>first_member->>'grade' or m->>'category'<>first_member->>'category'))
        then raise exception 'invalid_roster'; end if;
      insert into public.festival_registrations(
        id,festival_id,segment_slug,category,participant_name,institution,identity_key,participant_key,request_id,
        source,team_name,group_id,grade,contact_email,contact_phone,project_type,selected_olympiads,ca_application_id,
        submission_hash,status,email_verification_state,spot_card,desk_token,desk_fee,desk_segment,desk_payment)
      values(case when i=1 then leader else gen_random_uuid() end,p_festival,p_segment,m->>'category',
        m->>'name',m->>'institution',m->>'identity',m->>'person',case when i=1 then p_request else gen_random_uuid() end,
        'on_spot',p_team,case when mode='team' then leader end,m->>'grade',m->>'email',m->>'phone',
        nullif(m->>'projectType',''),m->'selectedOlympiads',case when i=1 then ca end,
        fingerprint,'spot_pending','desk',case when i=1 then card end,case when i=1 then gen_random_uuid() end,
        case when i=1 then fee end,seg->>'title',case when i=1 then case when fee=0 then 'free' else 'unpaid' end end);
    end loop;
    insert into public.audit_logs(action,entity_type,entity_id,after_data)
      values('spot_submitted','festival_registrations',leader::text,jsonb_build_object('festival',p_festival,'fee',fee,'members',n));
    return card;
  exception when unique_violation then return 'duplicate_member';
  end;
end $$;
revoke all on function public.submit_spot_registration(uuid,text,uuid,text,jsonb,jsonb,text) from public,anon,authenticated;
grant execute on function public.submit_spot_registration(uuid,text,uuid,text,jsonb,jsonb,text) to service_role;

-- A random private save link is separate from the opaque desk QR. Neither
-- registration number nor a photographed QR can be used to fetch this card.
create function public.spot_registration_card(p_card uuid,p_rate text) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
  if not public.desk_limit('card:'||p_rate,600) then return jsonb_build_object('error','limited'); end if;
  return (select jsonb_build_object('festival',f.title,'segment',r.desk_segment,'number',r.registration_number,
    'name',coalesce(nullif(r.team_name,''),r.participant_name),'category',r.category,'fee',r.desk_fee,
    'status',r.status,'token',r.desk_token,'olympiads',r.selected_olympiads,'project',r.project_type)
    from public.festival_registrations r join public.festivals f on f.id=r.festival_id
    where r.spot_card=p_card and r.email_verification_state='desk');
end $$;
revoke all on function public.spot_registration_card(uuid,text) from public,anon,authenticated;
grant execute on function public.spot_registration_card(uuid,text) to service_role;

-- Reads and decisions share scope and role checks. Only an explicit decision
-- takes a write lock. Re-check the original lookup under that lock.
create function public.festival_desk(p_mode text,p_festival uuid,p_token uuid,p_number text,
  p_action text,p_method text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  actor uuid:=auth.uid(); actor_email text; festival text; participant uuid;
  r public.festival_registrations%rowtype; ca public.campus_ambassador_applications%rowtype;
begin
  if actor is null or coalesce(public.current_admin_role()::text,'') not in ('editor','super_admin')
    then raise insufficient_privilege; end if;
  if not public.desk_limit('admin:'||actor::text,90) then return jsonb_build_object('error','limited'); end if;
  if p_action is null or p_action not in ('lookup','confirm','cancel') or
    (p_token is null)=(p_number is null) then return null; end if;
  select email into actor_email from auth.users where id=actor;
  select title into festival from public.festivals where id=p_festival;
  if not found then return null; end if;
  if p_mode='campus-ambassador' then
    if p_action='cancel' or p_method is not null then return null; end if;
    select id into participant from public.campus_ambassador_applications
      where festival_id=p_festival and (desk_token=p_token or reference_code=p_number);
    if not found then return null; end if;
    if p_action='confirm' then
      select * into ca from public.campus_ambassador_applications where id=participant and festival_id=p_festival for update;
      if not found or ca.email_verified_at is null or ca.status<>'approved' then return null; end if;
      if ca.desk_verified_at is null then
        update public.campus_ambassador_applications set desk_verified_at=now(),desk_verified_by=actor
          where id=participant returning * into ca;
        insert into public.audit_logs(actor_id,actor_email,action,entity_type,entity_id,after_data)
          values(actor,actor_email,'ca_desk_verified','campus_ambassador_applications',participant::text,
            jsonb_build_object('festival',p_festival,'verified_at',ca.desk_verified_at));
      end if;
    else
      select * into ca from public.campus_ambassador_applications where id=participant and festival_id=p_festival;
      if not found then return null; end if;
    end if;
    return jsonb_build_object('id',ca.id,'festival',festival,'number',ca.reference_code,'name',ca.applicant_name,
      'institution',ca.institution,'actor',ca.desk_verified_by,'at',ca.desk_verified_at,
      'status',case when ca.email_verified_at is null or ca.status<>'approved' then 'unverified'
        when ca.desk_verified_at is null then 'accepted' else 'verified' end);
  end if;
  if p_mode is distinct from 'spot-registration' then return null; end if;
  select id into participant from public.festival_registrations where festival_id=p_festival
    and desk_fee is not null and (desk_token=p_token or registration_number=p_number);
  if not found then return null; end if;
  if p_action<>'lookup' then
    select * into r from public.festival_registrations where id=participant and festival_id=p_festival for update;
    if not found then return null; end if;
    if r.status='spot_pending' then
      if p_action='confirm' and ((r.desk_fee>0 and coalesce(p_method,'') not in ('cash','mobile','bank','other'))
        or (r.desk_fee=0 and p_method is not null)) then return jsonb_build_object('error','method'); end if;
      if exists(select 1 from public.festival_registrations where group_id=participant and
          (status<>'spot_pending' or festival_id<>p_festival or segment_slug<>r.segment_slug))
        then raise exception 'roster_changed'; end if;
      update public.festival_registrations set
        status=case when p_action='confirm' then 'registered' else 'cancelled' end,
        desk_confirmed_by=case when p_action='confirm' then actor end,
        desk_confirmed_at=case when p_action='confirm' then now() end,
        participation_accepted_at=case when p_action='confirm' then now() end,
        desk_method=case when p_action='confirm' and id=participant then p_method end,
        desk_payment=case when p_action='confirm' and desk_payment='unpaid' then 'paid' else desk_payment end
        where (id=participant or group_id=participant) and festival_id=p_festival and status='spot_pending';
      insert into public.audit_logs(actor_id,actor_email,action,entity_type,entity_id,after_data)
        values(actor,actor_email,'spot_'||p_action,'festival_registrations',participant::text,
          jsonb_build_object('festival',p_festival,'fee',r.desk_fee,'method',case when p_action='confirm' then p_method end));
    end if;
  end if;
  select * into r from public.festival_registrations where id=participant and festival_id=p_festival;
  if not found then return null; end if;
  return jsonb_build_object('id',r.id,'festival',festival,'number',r.registration_number,
    'name',coalesce(nullif(r.team_name,''),r.participant_name),'institution',r.institution,
    'segment',r.desk_segment,'category',r.category,'fee',r.desk_fee,'status',r.status,
    'payment',r.desk_payment,'method',r.desk_method,'actor',r.desk_confirmed_by,'at',r.desk_confirmed_at,
    'olympiads',r.selected_olympiads,'project',r.project_type,
    'members',(select jsonb_agg(m.participant_name||' · '||m.institution||' · '||m.grade order by m.registration_number)
       from public.festival_registrations m where m.group_id=r.id and m.festival_id=p_festival));
exception when unique_violation then return jsonb_build_object('error','duplicate');
end $$;
revoke all on function public.festival_desk(text,uuid,uuid,text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.festival_desk(text,uuid,uuid,text,text,text) to authenticated;

-- One scoped read for the counters and latest desk entries. RLS and
-- column privileges apply, including to calls made directly through PostgREST.
create function public.spot_desk_overview(p_festival uuid,p_segment text,p_query text,p_status text,p_limit integer)
returns jsonb language sql stable security invoker set search_path='' as $$
  with matches as (
    select id,festival_id,desk_segment,registration_number,team_name,participant_name,
      status,desk_fee,desk_method,desk_payment,created_at
    from public.festival_registrations
    where public.current_admin_role() in ('editor','super_admin')
      and desk_fee is not null and not is_test
      and (p_festival is null or festival_id=p_festival)
      and (p_segment is null or segment_slug=p_segment)
      and (p_query is null or strpos(registration_number,p_query)>0)
  ), latest as (
    select * from matches where p_status is null or status=p_status
    order by created_at desc,id limit least(greatest(p_limit,1),1000)
  )
  select jsonb_build_object(
    'total',count(*),'spot_pending',count(*) filter(where status='spot_pending'),
    'registered',count(*) filter(where status='registered'),
    'cancelled',count(*) filter(where status='cancelled'),
    'entries',coalesce((select jsonb_agg(latest order by created_at desc,id) from latest),'[]'::jsonb)
  ) from matches;
$$;
revoke all on function public.spot_desk_overview(uuid,text,text,text,integer) from public,anon,service_role;
grant execute on function public.spot_desk_overview(uuid,text,text,text,integer) to authenticated;

-- Only confirmed desk rosters can be selected in results. Keep the existing
-- online email check, test exclusion, pagination, role and team restrictions.
create or replace function public.find_result_registrations(f uuid,s text,q text) returns table(id uuid,number text,team text,roster jsonb) language sql stable security invoker set search_path='' as $$
 with matches as (select distinct coalesce(r.group_id,r.id) as leader from public.festival_registrations r
 where not r.is_test and public.current_admin_role() in ('editor','super_admin') and r.festival_id=f and r.segment_slug=s
 and (strpos(lower(concat_ws(' ',r.registration_number,r.participant_name,r.team_name,r.institution)),lower(trim(q)))>0))
 select l.id,l.registration_number,l.team_name,jsonb_agg(jsonb_build_object('name',m.participant_name,'institution',m.institution,'grade',m.grade,'category',m.category) order by (m.id=l.id) desc,m.registration_number)
 from matches join public.festival_registrations l on l.id=matches.leader join public.festival_registrations m on coalesce(m.group_id,m.id)=l.id
 where m.festival_id=f and m.segment_slug=s group by l.id,l.registration_number,l.team_name
 having bool_and(not m.is_test and m.status='registered' and coalesce(m.email_verification_state in ('verified','desk'),false))
 order by l.registration_number limit 30;
$$;

create or replace function public.find_result_registrations_page(f uuid, s text, q text, page_offset integer, page_size integer)
returns table(id uuid, number text, team text, roster jsonb)
language sql stable security invoker set search_path='' as $$
  with matches as (
    select distinct coalesce(r.group_id,r.id) as leader
    from public.festival_registrations r
    where not r.is_test and public.current_admin_role() in ('editor','super_admin')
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
  having bool_and(not m.is_test and m.status='registered' and m.email_verification_state in ('verified','desk'))
  order by l.registration_number,l.id
  limit least(greatest(page_size,1),51) offset greatest(page_offset,0);
$$;
create or replace function public.check_result_link() returns trigger language plpgsql set search_path='' as $$
begin
 if new.registration_id is not null and not exists (
 select 1 from public.festival_registrations r where r.id=new.registration_id and coalesce(r.group_id,r.id)=r.id
 and r.festival_id=new.festival_id and r.segment_slug=new.segment_slug
 and not exists(select 1 from public.festival_registrations m where (m.id=r.id or m.group_id=r.id)
 and (m.status<>'registered' or m.email_verification_state not in ('verified','desk')))
 ) then raise exception 'Registration is unavailable for this result'; end if;
 return new;
end $$;

commit;
