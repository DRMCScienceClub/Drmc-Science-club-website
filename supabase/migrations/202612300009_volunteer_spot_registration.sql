begin;

-- Retire the public spot flow without deleting existing cards' registration
-- records, audit history or payments. Old pending entries stay pending.
drop function public.submit_spot_registration(uuid,text,uuid,text,jsonb,jsonb,text);
drop function public.spot_registration_card(uuid,text);

-- Preserve the CA protocol, verification rules and existing grants. Old
-- participant tokens and manual participant confirmation calls return nothing.
create or replace function public.festival_desk(p_mode text,p_festival uuid,p_token uuid,p_number text,
  p_action text,p_method text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  actor uuid:=auth.uid(); actor_email text; festival text; participant uuid;
  ca public.campus_ambassador_applications%rowtype;
begin
  if actor is null or coalesce(public.current_admin_role()::text,'') not in ('editor','super_admin')
    then raise insufficient_privilege; end if;
  if not public.desk_limit('admin:'||actor::text,90) then return jsonb_build_object('error','limited'); end if;
  if p_action is null or p_action not in ('lookup','confirm') or
    (p_token is null)=(p_number is null) then return null; end if;
  select email into actor_email from auth.users where id=actor;
  select title into festival from public.festivals where id=p_festival;
  if not found then return null; end if;
  if p_mode='campus-ambassador' then
    if p_method is not null then return null; end if;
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
  return null;
end $$;

-- The server verifies the session, constructs participant keys, and validates
-- classes, project types and Olympiad choices against the exact segment snapshot.
-- Only the server can supply the actor. Check the active profile again here.
create function public.register_spot_roster(p_actor uuid,p_festival uuid,p_segment text,p_request uuid,
  p_team text,p_members jsonb,p_rules jsonb,p_paid boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  seg jsonb; mode text; fee integer; m jsonb; first_member jsonb:=p_members->0;
  n integer:=jsonb_array_length(p_members); i integer:=0; leader uuid:=gen_random_uuid();
  ca uuid:=(first_member->>'caApplicationId')::uuid;
  previous public.festival_registrations%rowtype; fingerprint text; actor_email text;
begin
  select u.email into actor_email from public.profiles a join auth.users u on u.id=a.id
    where a.id=p_actor and a.is_active and a.role::text in ('editor','executive_admin','super_admin')
    for share of a;
  if not found then raise insufficient_privilege; end if;
  if not public.desk_limit('volunteer:'||p_actor::text,60) then
    return jsonb_build_object('error','rate_limit');
  end if;
  fingerprint:=encode(sha256(convert_to(jsonb_build_array(
    p_actor,p_festival,p_segment,p_team,p_members,p_paid,p_rules->'spotFee')::text,'UTF8')),'hex');
  perform pg_advisory_xact_lock(hashtextextended(p_request::text,0));
  select * into previous from public.festival_registrations where request_id=p_request for share;
  if found then
    if previous.recorded_by is distinct from p_actor or previous.submission_hash is distinct from fingerprint
      or previous.status<>'registered' or previous.desk_fee is null then raise exception 'retry_changed'; end if;
    leader:=previous.id;
  else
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
    if p_paid is distinct from (fee>0) then raise exception 'payment_acknowledgment_required'; end if;
    if ca is not null and not exists(select 1 from public.campus_ambassador_applications
      where id=ca and festival_id=p_festival and status='approved' and email_verified_at is not null)
      then raise exception 'invalid_ca'; end if;
    if exists(select 1 from public.festival_registrations r where r.festival_id=p_festival
      and r.segment_slug=p_segment and not r.is_test and r.status in ('registered','spot_pending')
      and lower(r.contact_email) in (select lower(value->>'email') from jsonb_array_elements(p_members)))
      then return jsonb_build_object('error','duplicate_member'); end if;
    for m in select value from jsonb_array_elements(p_members) loop
      i:=i+1;
      if (mode='team' and seg->>'sameInstitution'='true' and lower(m->>'institution')<>lower(first_member->>'institution'))
        or (coalesce(seg->>'allowMixedClasses','false')<>'true' and
          (m->>'grade'<>first_member->>'grade' or m->>'category'<>first_member->>'category'))
        then raise exception 'invalid_roster'; end if;
      insert into public.festival_registrations(
        id,festival_id,segment_slug,category,participant_name,institution,identity_key,participant_key,request_id,
        source,team_name,group_id,grade,contact_email,contact_phone,project_type,selected_olympiads,ca_application_id,
        submission_hash,status,email_verification_state,recorded_by,desk_confirmed_by,desk_confirmed_at,participation_accepted_at,desk_fee,desk_segment,desk_payment)
      values(case when i=1 then leader else gen_random_uuid() end,p_festival,p_segment,m->>'category',
        m->>'name',m->>'institution',m->>'identity',m->>'person',case when i=1 then p_request else gen_random_uuid() end,
        'on_spot',p_team,case when mode='team' then leader end,m->>'grade',m->>'email',m->>'phone',
        nullif(m->>'projectType',''),m->'selectedOlympiads',case when i=1 then ca end,
        fingerprint,'registered','desk',p_actor,p_actor,now(),now(),
        case when i=1 then fee end,seg->>'title',case when i=1 then case when fee=0 then 'free' else 'paid' end end);
    end loop;
    insert into public.audit_logs(actor_id,actor_email,action,entity_type,entity_id,after_data)
      values(p_actor,actor_email,'spot_registered','festival_registrations',leader::text,
        jsonb_build_object('festival',p_festival,'segment',p_segment,'fee',fee,'members',n,
          'payment',case when fee=0 then 'free' else 'paid' end));
  end if;

  return (select jsonb_build_object('segment',r.desk_segment,'team',r.team_name,'fee',r.desk_fee,
    'payment',r.desk_payment,'members',(select jsonb_agg(jsonb_build_object(
      'name',member.participant_name,'number',member.registration_number,'category',member.category)
      order by (member.id=leader) desc,member.registration_number)
      from public.festival_registrations member where member.id=leader or member.group_id=leader))
    from public.festival_registrations r where r.id=leader);
exception when unique_violation then return jsonb_build_object('error','duplicate_member');
end $$;
revoke all on function public.register_spot_roster(uuid,uuid,text,uuid,text,jsonb,jsonb,boolean)
  from public,anon,authenticated;
grant execute on function public.register_spot_roster(uuid,uuid,text,uuid,text,jsonb,jsonb,boolean)
  to service_role;

commit;
