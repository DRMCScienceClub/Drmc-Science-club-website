begin;

alter table public.festival_registrations
  add column confirmation_ref_hash text unique,
  add column participation_accepted_at timestamptz;
-- Older verified records were accepted through the existing lookup response.
update public.festival_registrations set participation_accepted_at=email_verified_at
  where email_verification_state='verified' and email_verified_at is not null;

create function public.festival_registration_request_exists(p_request uuid)
returns boolean language sql security definer set search_path='' as $$
  select exists(select 1 from public.festival_registrations where request_id=p_request)
$$;
revoke all on function public.festival_registration_request_exists(uuid) from public,anon,authenticated,service_role;
grant execute on function public.festival_registration_request_exists(uuid) to service_role;

create table public.festival_confirmation_challenges (
  id uuid primary key default gen_random_uuid(),
  registration_id uuid not null references public.festival_registrations(id) on delete cascade,
  code_hash text not null,
  ip_key text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  sent_at timestamptz,
  failed_at timestamptz,
  consumed_at timestamptz,
  attempts integer not null default 0
);
create index festival_confirmation_recent on public.festival_confirmation_challenges(registration_id,created_at desc);
create index festival_confirmation_ip_recent on public.festival_confirmation_challenges(ip_key,created_at desc);
alter table public.festival_confirmation_challenges enable row level security;
revoke all on public.festival_confirmation_challenges from public,anon,authenticated,service_role;

-- These RPCs are server-only. Browser roles cannot read email addresses,
-- challenges, references, or lookup grants.
create function public.festival_confirmation_roster(p_receipt uuid)
returns jsonb language sql security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'email',r.contact_email,'number',r.registration_number)
    order by case when r.id=p_receipt then 0 else 1 end,r.created_at,r.id),'[]'::jsonb)
  from public.festival_registrations r where r.id=p_receipt or r.group_id=p_receipt
$$;
revoke all on function public.festival_confirmation_roster(uuid) from public,anon,authenticated,service_role;
grant execute on function public.festival_confirmation_roster(uuid) to service_role;

create function public.festival_confirmation_roster_for_leader(p_ref_hash text)
returns jsonb language sql security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'email',m.contact_email,'number',m.registration_number)
    order by case when m.id=leader.id then 0 else 1 end,m.created_at,m.id),'[]'::jsonb)
  from public.festival_registrations leader
  join public.festival_registrations m on m.id=leader.id or m.group_id=leader.id
  where leader.confirmation_ref_hash=p_ref_hash and (leader.group_id is null or leader.group_id=leader.id)
    and leader.status='registered' and m.status='registered' and m.email_verification_state='pending'
$$;
revoke all on function public.festival_confirmation_roster_for_leader(text) from public,anon,authenticated,service_role;
grant execute on function public.festival_confirmation_roster_for_leader(text) to service_role;

create function public.festival_confirmation_member(p_ref_hash text)
returns jsonb language sql security definer set search_path='' as $$
  select jsonb_build_object('id',r.id,'email',r.contact_email,'number',r.registration_number)
  from public.festival_registrations r where r.confirmation_ref_hash=p_ref_hash
    and r.status='registered' and r.email_verification_state='pending'
$$;
revoke all on function public.festival_confirmation_member(text) from public,anon,authenticated,service_role;
grant execute on function public.festival_confirmation_member(text) to service_role;

create function public.set_festival_confirmation_reference(p_id uuid,p_ref_hash text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  if p_ref_hash !~ '^[a-f0-9]{64}$' then return false; end if;
  update public.festival_registrations set confirmation_ref_hash=p_ref_hash
    where id=p_id and (confirmation_ref_hash is null or confirmation_ref_hash=p_ref_hash);
  return found;
end $$;
revoke all on function public.set_festival_confirmation_reference(uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.set_festival_confirmation_reference(uuid,text) to service_role;

create function public.festival_confirmation_context(p_ref_hash text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.festival_registrations%rowtype; f public.festivals%rowtype;
  accepted_count integer; failed_count integer; member_count integer;
begin
  select * into r from public.festival_registrations where confirmation_ref_hash=p_ref_hash;
  if not found then return null; end if;
  select * into f from public.festivals where id=r.festival_id;
  select count(*),count(*) filter(where c.sent_at is not null),
    count(*) filter(where c.failed_at is not null)
    into member_count,accepted_count,failed_count
    from public.festival_registrations m
    left join lateral (select sent_at,failed_at from public.festival_confirmation_challenges
      where registration_id=m.id order by created_at desc,id desc limit 1) c on true
    where m.id=coalesce(r.group_id,r.id) or m.group_id=coalesce(r.group_id,r.id);
  return jsonb_build_object('festival',f.title,'segment',coalesce((select s->>'title'
    from jsonb_array_elements(coalesce(f.data->'segments','[]'::jsonb)) s
    where s->>'slug'=r.segment_slug limit 1),r.segment_slug),
    'number',r.registration_number,'team',r.team_name,
    'status',r.status,'verification',case when r.email_verification_state='pending' and (r.verification_expires_at is null or r.verification_expires_at<=now())
      then 'expired' else r.email_verification_state end,
    'participationDeadline',r.verification_expires_at,
    'codeExpiry',(select c.expires_at from public.festival_confirmation_challenges c
      where c.registration_id=r.id and c.failed_at is null and c.consumed_at is null order by c.created_at desc limit 1),
    'resendAfter',(select c.created_at+interval '60 seconds' from public.festival_confirmation_challenges c
      where c.registration_id=r.id and c.failed_at is null order by c.created_at desc limit 1),
    'memberCount',member_count,'isLeader',(r.group_id is null or r.group_id=r.id),
    'deliveryAccepted',accepted_count,'deliveryFailed',failed_count,
    'teamReady',not exists(select 1 from public.festival_registrations m
      where (m.id=coalesce(r.group_id,r.id) or m.group_id=coalesce(r.group_id,r.id))
      and (m.status<>'registered' or m.email_verification_state<>'verified')));
end $$;
revoke all on function public.festival_confirmation_context(text) from public,anon,authenticated,service_role;
grant execute on function public.festival_confirmation_context(text) to service_role;

create function public.issue_festival_confirmation(p_ref_hash text,p_code_hash text,p_ip_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.festival_registrations%rowtype; challenge_id uuid; expiry timestamptz;
begin
  select * into r from public.festival_registrations where confirmation_ref_hash=p_ref_hash for update;
  if not found then return jsonb_build_object('state','unavailable'); end if;
  if r.status<>'registered' or r.email_verification_state<>'pending' or r.verification_expires_at is null or r.verification_expires_at<=now()
    then return jsonb_build_object('state','unavailable'); end if;
  perform pg_advisory_xact_lock(hashtextextended(p_ip_key,1));
  if exists(select 1 from public.festival_confirmation_challenges
      where registration_id=r.id and failed_at is null and created_at>now()-interval '60 seconds')
    then return jsonb_build_object('state','cooldown'); end if;
  if (select count(*) from public.festival_confirmation_challenges
      where registration_id=r.id and created_at>now()-interval '1 hour')>=5
    or (select count(*) from public.festival_confirmation_challenges
      where ip_key=p_ip_key and created_at>now()-interval '1 hour')>=20
    then return jsonb_build_object('state','limited'); end if;
  update public.festival_confirmation_challenges set consumed_at=now()
    where registration_id=r.id and consumed_at is null;
  expiry:=now()+interval '10 minutes';
  insert into public.festival_confirmation_challenges(registration_id,code_hash,ip_key,expires_at)
    values(r.id,p_code_hash,p_ip_key,expiry) returning id into challenge_id;
  return jsonb_build_object('state','ready','challengeId',challenge_id,'email',r.contact_email,
    'number',r.registration_number,'team',r.team_name,'participationDeadline',r.verification_expires_at,
    'codeExpiry',expiry);
end $$;
revoke all on function public.issue_festival_confirmation(text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.issue_festival_confirmation(text,text,text) to service_role;

create function public.mark_festival_confirmation_delivery(p_id uuid,p_sent boolean)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  update public.festival_confirmation_challenges set
    sent_at=case when p_sent then now() else null end,
    failed_at=case when p_sent then null else now() end,
    consumed_at=case when p_sent then consumed_at else now() end
    where id=p_id and sent_at is null and failed_at is null;
  return found;
end $$;
revoke all on function public.mark_festival_confirmation_delivery(uuid,boolean) from public,anon,authenticated,service_role;
grant execute on function public.mark_festival_confirmation_delivery(uuid,boolean) to service_role;

create function public.confirm_festival_registration(p_ref_hash text,p_code_hash text,p_token_hash text)
returns text language plpgsql security definer set search_path='' as $$
declare r public.festival_registrations%rowtype; c public.festival_confirmation_challenges%rowtype;
begin
  select * into r from public.festival_registrations where confirmation_ref_hash=p_ref_hash for update;
  if not found then return 'invalid'; end if;
  if r.status='registered' and r.email_verification_state='verified' then return 'already_confirmed'; end if;
  if r.status<>'registered' or r.email_verification_state<>'pending' or r.verification_expires_at is null or r.verification_expires_at<=now()
    then return 'expired'; end if;
  select * into c from public.festival_confirmation_challenges where registration_id=r.id
    order by created_at desc limit 1 for update;
  if not found or c.consumed_at is not null or c.failed_at is not null or c.expires_at<=now()
    then return 'expired'; end if;
  if c.attempts>=5 then return 'limited'; end if;
  update public.festival_confirmation_challenges set attempts=attempts+1 where id=c.id;
  if c.code_hash<>p_code_hash then return 'invalid'; end if;
  update public.festival_confirmation_challenges set consumed_at=now() where id=c.id;
  update public.festival_registrations set email_verification_state='verified',
    email_verified_at=now(),participation_accepted_at=now(),verification_expires_at=null where id=r.id;
  insert into public.festival_lookup_grants(token_hash,email,expires_at)
    values(p_token_hash,r.contact_email,now()+interval '20 minutes');
  return 'confirmed';
end $$;
revoke all on function public.confirm_festival_registration(text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.confirm_festival_registration(text,text,text) to service_role;

-- General lookup ownership remains separate; explicit response records consent.
create or replace function public.festival_lookup_respond(p_token_hash text,p_id uuid,p_accept boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare own_email text; row_data public.festival_registrations%rowtype;
begin
  own_email:=public.festival_lookup_email(p_token_hash);
  if own_email is null then raise insufficient_privilege; end if;
  select * into row_data from public.festival_registrations where id=p_id for update;
  if not found or lower(row_data.contact_email)<>own_email then raise insufficient_privilege; end if;
  if row_data.status<>'registered' or row_data.email_verification_state<>'pending' then return false; end if;
  if row_data.verification_expires_at<=now() or not p_accept then
    update public.festival_registrations set status='cancelled',email_verification_state=case when email_verification_state='pending' then 'expired' else email_verification_state end
      where id=coalesce(row_data.group_id,row_data.id) or group_id=coalesce(row_data.group_id,row_data.id);
  else
    update public.festival_registrations set email_verification_state='verified',email_verified_at=now(),
      participation_accepted_at=now(),verification_expires_at=null where id=p_id;
  end if;
  return true;
end $$;

commit;
