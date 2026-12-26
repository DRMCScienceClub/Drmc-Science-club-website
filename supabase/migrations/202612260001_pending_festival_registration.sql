begin;

-- Online attempts live outside the participant table until every email is verified.
create table public.pending_festival_registrations (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique,
  payload_hash text not null check (payload_hash ~ '^[a-f0-9]{64}$'),
  festival_slug text not null,
  segment_slug text not null,
  team_name text not null,
  members jsonb not null check (jsonb_typeof(members)='array' and jsonb_array_length(members) between 1 and 100),
  rate_key text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now()+interval '24 hours'),
  finalized_id uuid references public.festival_registrations(id)
);
create table public.pending_festival_members (
  pending_id uuid not null references public.pending_festival_registrations(id) on delete cascade,
  position integer not null check (position between 1 and 100),
  ref_hash text not null unique check (ref_hash ~ '^[a-f0-9]{64}$'),
  verified_at timestamptz,
  primary key (pending_id,position)
);
create table public.pending_festival_codes (
  id uuid primary key default gen_random_uuid(),
  pending_id uuid not null,
  position integer not null,
  code_hash text not null check (code_hash ~ '^[a-f0-9]{64}$'),
  ip_key text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now()+interval '10 minutes'),
  sent_at timestamptz,
  failed_at timestamptz,
  consumed_at timestamptz,
  attempts integer not null default 0,
  foreign key (pending_id,position) references public.pending_festival_members(pending_id,position) on delete cascade
);
create index pending_festival_codes_member_recent on public.pending_festival_codes(pending_id,position,created_at desc);
create index pending_festival_codes_ip_recent on public.pending_festival_codes(ip_key,created_at desc);
create index pending_festival_expiry on public.pending_festival_registrations(expires_at);
alter table public.pending_festival_registrations enable row level security;
alter table public.pending_festival_members enable row level security;
alter table public.pending_festival_codes enable row level security;
revoke all on public.pending_festival_registrations,public.pending_festival_members,public.pending_festival_codes from public,anon,authenticated,service_role;

-- Expired attempts are removed on each new submission. A scheduled cleanup can
-- also call this server-only function, so abandoned personal data is removed.
create function public.prune_pending_festival_registrations() returns integer
language plpgsql security definer set search_path='' as $$
declare removed integer;
begin
  delete from public.pending_festival_registrations where expires_at<=now();
  get diagnostics removed=row_count;
  return removed;
end $$;
revoke all on function public.prune_pending_festival_registrations() from public,anon,authenticated,service_role;
grant execute on function public.prune_pending_festival_registrations() to service_role;

-- Supabase projects with pg_cron already enabled clean abandoned attempts
-- hourly. Projects without it still enforce expiry and prune on submissions;
-- enable pg_cron and schedule this job before accepting live traffic.
do $$ begin
  if exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='cron' and p.proname='schedule') then
    perform cron.schedule('prune-pending-festival-registrations','17 * * * *',
      'select public.prune_pending_festival_registrations()');
  end if;
end $$;

create function public.create_pending_festival_registration(p_request uuid,p_payload_hash text,
  p_festival text,p_segment text,p_team text,p_members jsonb,p_rate_key text,p_refs jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare saved public.pending_festival_registrations%rowtype; fest public.festivals%rowtype;
  item jsonb; i integer;
begin
  perform public.prune_pending_festival_registrations();
  perform pg_advisory_xact_lock(hashtextextended(p_request::text,0));
  select * into saved from public.pending_festival_registrations where request_id=p_request;
  if found then
    if saved.payload_hash<>p_payload_hash then raise exception 'retry_changed'; end if;
    return jsonb_build_object('id',saved.id,'existing',true);
  end if;
  if p_payload_hash !~ '^[a-f0-9]{64}$' or jsonb_typeof(p_members)<>'array'
    or jsonb_array_length(p_members) not between 1 and 100 or jsonb_typeof(p_refs)<>'array'
    or jsonb_array_length(p_refs)<>jsonb_array_length(p_members) then raise exception 'invalid_roster'; end if;
  select * into fest from public.festivals where slug=p_festival and status='published'
    and published_at<=now() and registration_status='open'
    and coalesce(data#>>'{registration,href}','')=''
    and (public.festival_registration_instant(data#>>'{registration,opensAt}') is null
      or now()>=public.festival_registration_instant(data#>>'{registration,opensAt}'))
    and (public.festival_registration_instant(data#>>'{registration,closesAt}') is null
      or now()<public.festival_registration_instant(data#>>'{registration,closesAt}')) for share;
  if not found or fest.data->>'status'='completed' then raise exception 'registration_unavailable'; end if;
  select s into item from jsonb_array_elements(coalesce(fest.data->'segments','[]'::jsonb)) s where s->>'slug'=p_segment;
  if item is null or coalesce(item->>'registrationMode','') not in ('individual','team')
    or item->>'registrationMode'='closed' then raise exception 'registration_unavailable'; end if;
  if item->>'registrationMode'='individual' and (jsonb_array_length(p_members)<>1 or p_team<>'')
    then raise exception 'invalid_roster'; end if;
  if item->>'registrationMode'='team' and (length(btrim(p_team)) not between 1 and 100
    or jsonb_array_length(p_members) not between (item->>'minMembers')::integer and (item->>'maxMembers')::integer)
    then raise exception 'invalid_roster'; end if;
  if (select count(*) from public.pending_festival_registrations
      where rate_key=p_rate_key and created_at>now()-interval '1 hour')>=10
    then raise exception 'submission_rate_limit_exceeded'; end if;
  insert into public.pending_festival_registrations(request_id,payload_hash,festival_slug,segment_slug,team_name,members,rate_key)
    values(p_request,p_payload_hash,p_festival,p_segment,p_team,p_members,p_rate_key) returning * into saved;
  for i in 1..jsonb_array_length(p_members) loop
    if coalesce(p_refs->>(i-1),'') !~ '^[a-f0-9]{64}$' then raise exception 'invalid_reference'; end if;
    insert into public.pending_festival_members(pending_id,position,ref_hash)
      values(saved.id,i,p_refs->>(i-1));
  end loop;
  return jsonb_build_object('id',saved.id,'existing',false);
end $$;
revoke all on function public.create_pending_festival_registration(uuid,text,text,text,text,jsonb,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.create_pending_festival_registration(uuid,text,text,text,text,jsonb,text,jsonb) to service_role;

create function public.pending_festival_roster(p_id uuid)
returns jsonb language sql security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('position',m.position,'email',p.members->(m.position-1)->>'email','refHash',m.ref_hash)
    order by m.position),'[]'::jsonb)
  from public.pending_festival_registrations p join public.pending_festival_members m on m.pending_id=p.id
  where p.id=p_id and p.expires_at>now() and p.finalized_id is null and m.verified_at is null
$$;
revoke all on function public.pending_festival_roster(uuid) from public,anon,authenticated,service_role;
grant execute on function public.pending_festival_roster(uuid) to service_role;

create function public.pending_festival_member(p_ref_hash text)
returns jsonb language sql security definer set search_path='' as $$
  select jsonb_build_object('pendingId',p.id,'request',p.request_id,'position',m.position,
    'email',p.members->(m.position-1)->>'email')
  from public.pending_festival_members m join public.pending_festival_registrations p on p.id=m.pending_id
  where m.ref_hash=p_ref_hash and p.expires_at>now() and p.finalized_id is null and m.verified_at is null
$$;
revoke all on function public.pending_festival_member(text) from public,anon,authenticated,service_role;
grant execute on function public.pending_festival_member(text) to service_role;

create function public.pending_festival_roster_for_ref(p_ref_hash text)
returns jsonb language sql security definer set search_path='' as $$
  select public.pending_festival_roster(m.pending_id) from public.pending_festival_members m
    where m.ref_hash=p_ref_hash and m.position=1
$$;
revoke all on function public.pending_festival_roster_for_ref(text) from public,anon,authenticated,service_role;
grant execute on function public.pending_festival_roster_for_ref(text) to service_role;

create function public.pending_festival_context(p_ref_hash text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare p public.pending_festival_registrations%rowtype; m public.pending_festival_members%rowtype;
  fest public.festivals%rowtype; member_count integer; verified_count integer;
begin
  select * into m from public.pending_festival_members where ref_hash=p_ref_hash;
  if not found then return null; end if;
  select * into p from public.pending_festival_registrations where id=m.pending_id;
  if not found then return null; end if;
  select * into fest from public.festivals where slug=p.festival_slug;
  select count(*),count(*) filter(where verified_at is not null) into member_count,verified_count
    from public.pending_festival_members where pending_id=p.id;
  return jsonb_build_object('festival',fest.title,'segment',coalesce((select s->>'title'
      from jsonb_array_elements(coalesce(fest.data->'segments','[]'::jsonb)) s
      where s->>'slug'=p.segment_slug limit 1),p.segment_slug),
    'number',(select registration_number from public.festival_registrations where id=p.finalized_id),
    'team',p.team_name,'status',case when p.finalized_id is null then 'pending' else 'registered' end,
    'verification',case when p.finalized_id is not null or m.verified_at is not null then 'verified'
      when p.expires_at<=now() then 'expired' else 'pending' end,
    'participationDeadline',p.expires_at,
    'codeExpiry',(select c.expires_at from public.pending_festival_codes c where c.pending_id=p.id and c.position=m.position
      and c.failed_at is null and c.consumed_at is null order by c.created_at desc limit 1),
    'resendAfter',(select c.created_at+interval '60 seconds' from public.pending_festival_codes c
      where c.pending_id=p.id and c.position=m.position and c.failed_at is null order by c.created_at desc limit 1),
    'memberCount',member_count,'isLeader',m.position=1,'deliveryAccepted',0,'deliveryFailed',0,
    'teamReady',p.finalized_id is not null or verified_count=member_count);
end $$;
revoke all on function public.pending_festival_context(text) from public,anon,authenticated,service_role;
grant execute on function public.pending_festival_context(text) to service_role;

create function public.issue_pending_festival_code(p_ref_hash text,p_code_hash text,p_ip_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare p public.pending_festival_registrations%rowtype; m public.pending_festival_members%rowtype;
  challenge uuid;
begin
  select * into m from public.pending_festival_members where ref_hash=p_ref_hash for update;
  if not found then return jsonb_build_object('state','unavailable'); end if;
  select * into p from public.pending_festival_registrations where id=m.pending_id;
  if p.expires_at<=now() or p.finalized_id is not null or m.verified_at is not null then return jsonb_build_object('state','unavailable'); end if;
  perform pg_advisory_xact_lock(hashtextextended(p_ip_key,1));
  if exists(select 1 from public.pending_festival_codes where pending_id=p.id and position=m.position
      and failed_at is null and created_at>now()-interval '60 seconds') then return jsonb_build_object('state','cooldown'); end if;
  if (select count(*) from public.pending_festival_codes where pending_id=p.id and position=m.position
      and created_at>now()-interval '1 hour')>=5
    or (select count(*) from public.pending_festival_codes where ip_key=p_ip_key
      and created_at>now()-interval '1 hour')>=20 then return jsonb_build_object('state','limited'); end if;
  update public.pending_festival_codes set consumed_at=now() where pending_id=p.id and position=m.position and consumed_at is null;
  insert into public.pending_festival_codes(pending_id,position,code_hash,ip_key)
    values(p.id,m.position,p_code_hash,p_ip_key) returning id into challenge;
  return jsonb_build_object('state','ready','challengeId',challenge,'codeExpiry',now()+interval '10 minutes',
    'participationDeadline',p.expires_at);
end $$;
revoke all on function public.issue_pending_festival_code(text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.issue_pending_festival_code(text,text,text) to service_role;

create function public.mark_pending_festival_delivery(p_id uuid,p_sent boolean)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  update public.pending_festival_codes set sent_at=case when p_sent then now() end,
    failed_at=case when not p_sent then now() end,
    consumed_at=case when not p_sent then now() end
    where id=p_id and sent_at is null and failed_at is null;
  return found;
end $$;
revoke all on function public.mark_pending_festival_delivery(uuid,boolean) from public,anon,authenticated,service_role;
grant execute on function public.mark_pending_festival_delivery(uuid,boolean) to service_role;

create function public.verify_pending_festival_code(p_ref_hash text,p_code_hash text,p_token_hash text)
returns text language plpgsql security definer set search_path='' as $$
declare p public.pending_festival_registrations%rowtype; m public.pending_festival_members%rowtype;
  c public.pending_festival_codes%rowtype; receipt uuid; fest_id uuid;
begin
  if coalesce(p_token_hash,'') !~ '^[a-f0-9]{64}$' then return 'invalid'; end if;
  select * into m from public.pending_festival_members where ref_hash=p_ref_hash;
  if not found then return 'invalid'; end if;
  select * into p from public.pending_festival_registrations where id=m.pending_id for update;
  if p.finalized_id is not null then return 'already_confirmed'; end if;
  if p.expires_at<=now() then return 'expired'; end if;
  if m.verified_at is not null then return 'waiting'; end if;
  select * into c from public.pending_festival_codes where pending_id=p.id and position=m.position
    order by created_at desc limit 1 for update;
  if not found or c.failed_at is not null or c.consumed_at is not null or c.expires_at<=now() then return 'expired'; end if;
  if c.attempts>=5 then return 'limited'; end if;
  update public.pending_festival_codes set attempts=attempts+1 where id=c.id;
  if c.code_hash<>p_code_hash then return 'invalid'; end if;
  if exists(select 1 from public.pending_festival_members where pending_id=p.id
      and position<>m.position and verified_at is null) then
    update public.pending_festival_members set verified_at=now() where pending_id=p.id and position=m.position;
    update public.pending_festival_codes set consumed_at=now() where id=c.id;
    return 'waiting';
  end if;
  select id into fest_id from public.festivals where slug=p.festival_slug;
  -- Legacy unverified rows have no valid claim. Release them before the final
  -- atomic insert. Verified and historical claims remain protected.
  begin
    update public.festival_registrations r set status='cancelled',email_verification_state='expired'
      where r.festival_id=fest_id and r.segment_slug=p.segment_slug and r.status='registered'
        and r.email_verification_state='pending'
        and coalesce(r.group_id,r.id) in (
          select coalesce(x.group_id,x.id) from public.festival_registrations x
          where x.festival_id=fest_id and x.segment_slug=p.segment_slug
            and x.status='registered' and x.email_verification_state='pending'
            and lower(x.contact_email) in
              (select lower(value->>'email') from jsonb_array_elements(p.members)));
    receipt:=public.register_festival_roster(p.festival_slug,p.segment_slug,p.team_name,p.request_id,p.rate_key,p.members);
  exception when others then
    if sqlerrm like 'email_already_registered%' or sqlerrm='duplicate_member' then return 'already_registered'; end if;
    return 'unavailable';
  end;
  update public.pending_festival_members set verified_at=now() where pending_id=p.id and position=m.position;
  update public.pending_festival_codes set consumed_at=now() where id=c.id;
  update public.festival_registrations set email_verification_state='verified',email_verified_at=now(),
    participation_accepted_at=now(),verification_expires_at=null
    where id=receipt or group_id=receipt;
  update public.pending_festival_registrations set finalized_id=receipt where id=p.id;
  insert into public.festival_lookup_grants(token_hash,email,expires_at)
    values(p_token_hash,p.members->0->>'email',now()+interval '20 minutes');
  return 'confirmed';
end $$;
revoke all on function public.verify_pending_festival_code(text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.verify_pending_festival_code(text,text,text) to service_role;

commit;
