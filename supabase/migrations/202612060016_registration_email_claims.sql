begin;

-- Historical rows are not silently verified or altered. They require review.
alter table public.festival_registrations
  add column email_verification_state text not null default 'legacy_review'
    check (email_verification_state in ('legacy_review','pending','verified','expired')),
  add column verification_expires_at timestamptz,
  add column email_verified_at timestamptz,
  add column verification_invited_at timestamptz;
alter table public.festival_registrations
  alter column email_verification_state set default 'pending';

-- This index is the final concurrency guard for every individual, leader and
-- teammate. Category is intentionally absent from the uniqueness scope.
create unique index festival_active_segment_email_unique
  on public.festival_registrations(festival_id,segment_slug,lower(contact_email))
  where status='registered' and email_verification_state in ('pending','verified')
    and contact_email is not null;

-- Keep the existing publication, eligibility, rate limit and retry logic.
-- Serialize claims within a segment, then let the unique index cover every
-- writer (including concurrent manual entries and future roster editors).
alter function public.register_festival_roster(text,text,text,uuid,text,jsonb)
  rename to register_festival_roster_validated_legacy;
create function public.register_festival_roster(p_festival text,p_segment text,p_team text,
  p_request uuid,p_rate_key text,p_members jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare fest_id uuid; member jsonb; email text; seen text[] := '{}'; pos integer := 0;
  normalized jsonb := '[]'::jsonb; existing uuid;
begin
  if jsonb_typeof(p_members)<>'array' or jsonb_array_length(p_members) not between 1 and 100
    then raise exception 'invalid_roster'; end if;
  -- The original function handles a successful request ID before revalidating.
  -- Preserve that behavior here, including a changed-payload rejection there.
  select id into existing from public.festival_registrations where request_id=p_request;
  if existing is not null then
    select jsonb_agg(jsonb_set(m,'{email}',to_jsonb(lower(btrim(coalesce(m->>'email',''))))) order by ordinality)
      into normalized from jsonb_array_elements(p_members) with ordinality as entries(m,ordinality);
    return public.register_festival_roster_validated_legacy(p_festival,p_segment,p_team,
      p_request,p_rate_key,normalized);
  end if;
  select id into fest_id from public.festivals where slug=p_festival;
  if fest_id is null then raise exception 'registration_unavailable'; end if;
  perform pg_advisory_xact_lock(hashtextextended(fest_id::text||':'||p_segment,0));
  -- Expired pending claims release the whole team's place, preserving history.
  update public.festival_registrations r set status='cancelled',
    email_verification_state=case when r.email_verification_state='pending' then 'expired' else r.email_verification_state end
    where r.festival_id=fest_id and r.segment_slug=p_segment and r.status='registered'
      and coalesce(r.group_id,r.id) in (
        select coalesce(x.group_id,x.id) from public.festival_registrations x
        where x.festival_id=fest_id and x.segment_slug=p_segment and x.status='registered'
          and x.email_verification_state='pending' and x.verification_expires_at<=now());
  for member in select value from jsonb_array_elements(p_members) loop
    pos := pos+1;
    email := lower(btrim(coalesce(member->>'email','')));
    if length(email)>254 or email !~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
      then raise exception 'participant_email_required_%',pos; end if;
    if email=any(seen) then raise exception 'duplicate_roster_email_%',pos; end if;
    seen := array_append(seen,email);
    if exists(select 1 from public.festival_registrations r
      where r.festival_id=fest_id and r.segment_slug=p_segment and r.status='registered'
      and lower(r.contact_email)=email
      and (r.email_verification_state in ('pending','verified','legacy_review')))
      then raise exception 'email_already_registered_%',pos; end if;
    normalized := normalized || jsonb_build_array(jsonb_set(member,'{email}',to_jsonb(email)));
  end loop;
  return public.register_festival_roster_validated_legacy(p_festival,p_segment,p_team,
    p_request,p_rate_key,normalized);
exception when unique_violation then raise exception 'email_already_registered';
end $$;
revoke all on function public.register_festival_roster_validated_legacy(text,text,text,uuid,text,jsonb)
  from public,anon,authenticated,service_role;
revoke all on function public.register_festival_roster(text,text,text,uuid,text,jsonb)
  from public,anon,authenticated,service_role;
grant execute on function public.register_festival_roster(text,text,text,uuid,text,jsonb) to service_role;

create function public.prepare_new_registration_claim() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.email_verification_state='pending' and new.verification_expires_at is null then
    new.verification_expires_at := now()+interval '24 hours';
  end if;
  if new.contact_email is not null then new.contact_email:=lower(btrim(new.contact_email)); end if;
  return new;
end $$;
create trigger festival_registration_claim_defaults before insert or update of contact_email,email_verification_state
  on public.festival_registrations for each row execute function public.prepare_new_registration_claim();

-- Paper entry calls the existing validated function in the same transaction,
-- then attaches the required email. The deferred trigger rejects old callers
-- that omit email, and the index rejects a conflicting active online entry.
create function public.transcribe_festival_registration_v2(p_festival uuid,p_segment text,p_name text,
  p_institution text,p_team text,p_sheet text,p_serial integer,p_confirm boolean,p_grade text,
  p_category text,p_email text)
returns uuid language plpgsql security definer set search_path='' as $$
declare receipt uuid; normalized text := lower(btrim(coalesce(p_email,'')));
begin
  if length(normalized)>254 or normalized !~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    then raise exception 'participant_email_required'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_festival::text||':'||p_segment,0));
  update public.festival_registrations r set status='cancelled',
    email_verification_state=case when r.email_verification_state='pending' then 'expired' else r.email_verification_state end
    where r.festival_id=p_festival and r.segment_slug=p_segment and r.status='registered'
      and coalesce(r.group_id,r.id) in (
        select coalesce(x.group_id,x.id) from public.festival_registrations x
        where x.festival_id=p_festival and x.segment_slug=p_segment and x.status='registered'
          and x.email_verification_state='pending' and x.verification_expires_at<=now());
  if exists(select 1 from public.festival_registrations r
    where r.festival_id=p_festival and r.segment_slug=p_segment and r.status='registered'
      and lower(r.contact_email)=normalized and r.email_verification_state in ('pending','verified','legacy_review'))
    then raise exception 'email_already_registered'; end if;
  receipt:=public.transcribe_festival_registration_v2(p_festival,p_segment,p_name,p_institution,p_team,
    p_sheet,p_serial,p_confirm,p_grade,p_category);
  update public.festival_registrations set contact_email=normalized where id=receipt;
  return receipt;
exception when unique_violation then raise exception 'email_already_registered';
end $$;
revoke all on function public.transcribe_festival_registration_v2(uuid,text,text,text,text,text,integer,boolean,text,text,text)
  from public,anon,service_role,authenticated;
grant execute on function public.transcribe_festival_registration_v2(uuid,text,text,text,text,text,integer,boolean,text,text,text)
  to authenticated;

-- Old RPC signatures may still be called. Require an email on every NEW row
-- at transaction end, after the existing roster function completes the leader.
create function public.require_new_registration_email() returns trigger
language plpgsql security definer set search_path='' as $$
declare saved public.festival_registrations%rowtype;
begin
  select * into saved from public.festival_registrations where id=new.id;
  if found and saved.email_verification_state<>'legacy_review' and (saved.contact_email is null or
      saved.contact_email !~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$') then
    raise exception 'participant_email_required';
  end if;
  return null;
end $$;
create constraint trigger festival_registration_email_required
  after insert on public.festival_registrations deferrable initially deferred
  for each row execute function public.require_new_registration_email();
create constraint trigger festival_registration_email_kept
  after update of contact_email,email_verification_state,status,group_id
  on public.festival_registrations deferrable initially deferred
  for each row execute function public.require_new_registration_email();

create function public.registration_email_claim_conflicts()
returns table(registration_id uuid,festival_id uuid,segment_slug text,contact_email text,problem text)
language plpgsql security definer set search_path='' as $$
begin
  if coalesce(public.current_admin_role()::text,'') not in ('editor','super_admin') then
    raise insufficient_privilege; end if;
  return query select r.id,r.festival_id,r.segment_slug,r.contact_email,
    case when r.contact_email is null then 'missing_email'
      when count(*) over(partition by r.festival_id,r.segment_slug,lower(r.contact_email))>1 then 'duplicate_email'
      else 'unverified_legacy' end
  from public.festival_registrations r
  where r.email_verification_state='legacy_review' and r.status='registered';
end
$$;
revoke all on function public.registration_email_claim_conflicts() from public,anon,authenticated,service_role;
grant execute on function public.registration_email_claim_conflicts() to authenticated;

-- A successful request ID can be retried safely without spamming all members.
create function public.claim_registration_verification_delivery(p_request uuid)
returns text[] language plpgsql security definer set search_path='' as $$
declare leader_id uuid; emails text[];
begin
  select id into leader_id from public.festival_registrations where request_id=p_request for update;
  if leader_id is null then return '{}'; end if;
  select array_agg(distinct contact_email) into emails from public.festival_registrations
    where (id=leader_id or group_id=leader_id) and status='registered'
      and email_verification_state='pending'
      and (verification_invited_at is null or verification_invited_at<now()-interval '5 minutes');
  update public.festival_registrations set verification_invited_at=now()
    where (id=leader_id or group_id=leader_id) and contact_email=any(coalesce(emails,'{}'));
  return coalesce(emails,'{}');
end $$;
revoke all on function public.claim_registration_verification_delivery(uuid)
  from public,anon,authenticated,service_role;
grant execute on function public.claim_registration_verification_delivery(uuid) to service_role;

-- Supabase email OTP proves control of the address. The JWT is checked by
-- auth.uid(); no submitted email or registration number grants access alone.
create function public.my_festival_registrations(p_number text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare own_email text; answer jsonb;
begin
  select lower(email) into own_email from auth.users where id=auth.uid() and email_confirmed_at is not null;
  if own_email is null then raise insufficient_privilege; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',r.id,'festival',f.title,'festivalSlug',f.slug,'segmentSlug',r.segment_slug,
    'segment',coalesce((select s->>'title' from jsonb_array_elements(f.data->'segments') s
      where s->>'slug'=r.segment_slug limit 1),r.segment_slug),
    'number',r.registration_number,'name',r.participant_name,'team',r.team_name,
    'institution',r.institution,'grade',r.grade,'category',r.category,
    'status',r.status,'verification',case when r.email_verification_state='pending'
      and r.verification_expires_at<=now() then 'expired' else r.email_verification_state end,
    'expiresAt',r.verification_expires_at,
    'teamReady',not exists(select 1 from public.festival_registrations teammate
      where (teammate.id=coalesce(r.group_id,r.id) or teammate.group_id=coalesce(r.group_id,r.id))
      and teammate.status='registered' and teammate.email_verification_state<>'verified')
  ) order by r.created_at desc),'[]'::jsonb) into answer
  from public.festival_registrations r join public.festivals f on f.id=r.festival_id
  where lower(r.contact_email)=own_email and
    (p_number is null or r.registration_number=p_number or exists (
      select 1 from public.festival_registrations teammate
      where teammate.registration_number=p_number and
        coalesce(teammate.group_id,teammate.id)=coalesce(r.group_id,r.id)));
  return answer;
end $$;
revoke all on function public.my_festival_registrations(text) from public,anon,service_role,authenticated;
grant execute on function public.my_festival_registrations(text) to authenticated;

create function public.respond_to_festival_place(p_id uuid,p_accept boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare own_email text; row_data public.festival_registrations%rowtype;
begin
  select lower(email) into own_email from auth.users where id=auth.uid() and email_confirmed_at is not null;
  if own_email is null then raise insufficient_privilege; end if;
  select * into row_data from public.festival_registrations where id=p_id for update;
  if not found or lower(row_data.contact_email)<>own_email then raise insufficient_privilege; end if;
  if row_data.status<>'registered' or row_data.email_verification_state<>'pending' then return false; end if;
  if row_data.verification_expires_at<=now() or not p_accept then
    update public.festival_registrations set status='cancelled',
      email_verification_state=case when email_verification_state='pending' then 'expired' else email_verification_state end
      where id=coalesce(row_data.group_id,row_data.id) or group_id=coalesce(row_data.group_id,row_data.id);
  else
    update public.festival_registrations set email_verification_state='verified',
      email_verified_at=now(),verification_expires_at=null where id=p_id;
  end if;
  return true;
end $$;
revoke all on function public.respond_to_festival_place(uuid,boolean) from public,anon,service_role,authenticated;
grant execute on function public.respond_to_festival_place(uuid,boolean) to authenticated;

create function public.cancel_festival_place(p_id uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare target public.festival_registrations%rowtype;
begin
  if coalesce(public.current_admin_role()::text,'') not in ('editor','super_admin') then
    raise insufficient_privilege; end if;
  select * into target from public.festival_registrations where id=p_id for update;
  if not found or target.status<>'registered' then return false; end if;
  update public.festival_registrations set status='cancelled'
    where id=coalesce(target.group_id,target.id) or group_id=coalesce(target.group_id,target.id);
  insert into public.audit_logs(actor_id,actor_email,action,entity_type,entity_id,before_data)
    values(auth.uid(),(select email from auth.users where id=auth.uid()),'cancel',
      'festival_registrations',p_id::text,
      jsonb_build_object('registration_number',target.registration_number,'festival_id',target.festival_id));
  return true;
end $$;
revoke all on function public.cancel_festival_place(uuid) from public,anon,service_role,authenticated;
grant execute on function public.cancel_festival_place(uuid) to authenticated;

create function public.my_festival_registration_card(p_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare own_email text; leader_id uuid; answer jsonb;
begin
  select lower(email) into own_email from auth.users where id=auth.uid() and email_confirmed_at is not null;
  if own_email is null then raise insufficient_privilege; end if;
  select coalesce(group_id,id) into leader_id from public.festival_registrations
    where id=p_id and lower(contact_email)=own_email and status='registered'
      and email_verification_state='verified';
  if leader_id is null then return null; end if;
  if exists(select 1 from public.festival_registrations
    where (id=leader_id or group_id=leader_id) and
      (status<>'registered' or email_verification_state<>'verified')) then return null; end if;
  select jsonb_build_object('festival',f.title,'segment',coalesce((select s->>'title'
    from jsonb_array_elements(f.data->'segments') s where s->>'slug'=leader.segment_slug limit 1),leader.segment_slug),
    'number',leader.registration_number,'team',leader.team_name,'status','Confirmed',
    'venue',nullif(f.data->>'venue',''),
    'schedule',(select jsonb_build_object('date',day->>'date','time',item->>'time','venue',item->>'venue')
      from jsonb_array_elements(coalesce(f.data->'schedule','[]'::jsonb)) day
      cross join lateral jsonb_array_elements(coalesce(day->'items','[]'::jsonb)) item
      where item->>'segmentSlug'=leader.segment_slug limit 1),
    'members',(select jsonb_agg(jsonb_build_object('name',m.participant_name,
      'institution',m.institution,'grade',m.grade,'category',m.category,'number',m.registration_number)
      order by case when m.id=leader_id then 0 else 1 end,m.created_at,m.id)
      from public.festival_registrations m where m.id=leader_id or m.group_id=leader_id))
    into answer from public.festival_registrations leader join public.festivals f on f.id=leader.festival_id
    where leader.id=leader_id;
  return answer;
end $$;
revoke all on function public.my_festival_registration_card(uuid) from public,anon,service_role,authenticated;
grant execute on function public.my_festival_registration_card(uuid) to authenticated;

-- Access to pending claims and verification metadata is through narrow RPCs.
grant select (email_verification_state,verification_expires_at,email_verified_at,contact_email)
  on public.festival_registrations to authenticated;

commit;
