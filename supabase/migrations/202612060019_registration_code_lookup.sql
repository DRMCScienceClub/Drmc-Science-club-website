begin;

-- Retire the old Supabase Auth based participant endpoints. Admin CMS RPCs remain unchanged.
revoke execute on function public.my_festival_registrations(text) from authenticated;
revoke execute on function public.respond_to_festival_place(uuid,boolean) from authenticated;
revoke execute on function public.my_festival_registration_card(uuid) from authenticated;

-- Private, server-only lookup state. No browser role can read codes or grants.
create table public.festival_lookup_challenges (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  email_key text not null,
  ip_key text not null,
  code_hash text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  attempts integer not null default 0,
  consumed_at timestamptz
);
create index festival_lookup_challenges_limits on public.festival_lookup_challenges(email_key,created_at desc);
create index festival_lookup_challenges_ip_limits on public.festival_lookup_challenges(ip_key,created_at desc);
alter table public.festival_lookup_challenges enable row level security;
revoke all on public.festival_lookup_challenges from public,anon,authenticated;
grant select,insert,update on public.festival_lookup_challenges to service_role;

create table public.festival_lookup_grants (
  token_hash text primary key,
  email text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
alter table public.festival_lookup_grants enable row level security;
revoke all on public.festival_lookup_grants from public,anon,authenticated;
grant select,insert,delete on public.festival_lookup_grants to service_role;

create function public.request_festival_lookup(p_email text,p_email_key text,p_ip_key text,p_code_hash text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(p_email_key,0));
  perform pg_advisory_xact_lock(hashtextextended(p_ip_key,1));
  if exists(select 1 from public.festival_lookup_challenges where email_key=p_email_key and created_at>now()-interval '60 seconds')
    or (select count(*) from public.festival_lookup_challenges where email_key=p_email_key and created_at>now()-interval '1 hour')>=5
    or (select count(*) from public.festival_lookup_challenges where ip_key=p_ip_key and created_at>now()-interval '1 hour')>=20
  then return false; end if;
  update public.festival_lookup_challenges set consumed_at=now() where email_key=p_email_key and consumed_at is null;
  insert into public.festival_lookup_challenges(email,email_key,ip_key,code_hash,expires_at)
    values(lower(btrim(p_email)),p_email_key,p_ip_key,p_code_hash,now()+interval '10 minutes');
  return true;
end $$;
revoke all on function public.request_festival_lookup(text,text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.request_festival_lookup(text,text,text,text) to service_role;

create function public.verify_festival_lookup(p_email_key text,p_code_hash text,p_token_hash text)
returns boolean language plpgsql security definer set search_path='' as $$
declare challenge public.festival_lookup_challenges%rowtype;
begin
  select * into challenge from public.festival_lookup_challenges where email_key=p_email_key
    order by created_at desc limit 1 for update;
  if not found or challenge.consumed_at is not null or challenge.expires_at<=now() or challenge.attempts>=5 then return false; end if;
  update public.festival_lookup_challenges set attempts=attempts+1 where id=challenge.id;
  if challenge.code_hash<>p_code_hash then return false; end if;
  update public.festival_lookup_challenges set consumed_at=now() where id=challenge.id;
  insert into public.festival_lookup_grants(token_hash,email,expires_at)
    values(p_token_hash,challenge.email,now()+interval '20 minutes');
  return true;
end $$;
revoke all on function public.verify_festival_lookup(text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.verify_festival_lookup(text,text,text) to service_role;

create function public.festival_lookup_email(p_token_hash text)
returns text language sql security definer set search_path='' as $$
  select email from public.festival_lookup_grants where token_hash=p_token_hash and expires_at>now()
$$;
revoke all on function public.festival_lookup_email(text) from public,anon,authenticated,service_role;
grant execute on function public.festival_lookup_email(text) to service_role;

create function public.festival_lookup_rows(p_token_hash text,p_number text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare own_email text; answer jsonb;
begin
  own_email:=public.festival_lookup_email(p_token_hash);
  if own_email is null then raise insufficient_privilege; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',r.id,'festival',f.title,'segment',coalesce((select s->>'title' from jsonb_array_elements(coalesce(f.data->'segments','[]'::jsonb)) s where s->>'slug'=r.segment_slug limit 1),r.segment_slug),
    'number',r.registration_number,'name',r.participant_name,'team',r.team_name,
    'institution',r.institution,'grade',r.grade,'category',r.category,
    'status',r.status,'verification',case when r.email_verification_state='pending' and r.verification_expires_at<=now() then 'expired' else r.email_verification_state end,
    'expiresAt',r.verification_expires_at,
    'teamReady',not exists(select 1 from public.festival_registrations m where (m.id=coalesce(r.group_id,r.id) or m.group_id=coalesce(r.group_id,r.id)) and (m.status<>'registered' or m.email_verification_state<>'verified'))
  ) order by r.created_at desc),'[]'::jsonb) into answer
  from public.festival_registrations r join public.festivals f on f.id=r.festival_id
  where lower(r.contact_email)=own_email and (p_number is null or r.registration_number=p_number);
  return answer;
end $$;
revoke all on function public.festival_lookup_rows(text,text) from public,anon,authenticated,service_role;
grant execute on function public.festival_lookup_rows(text,text) to service_role;

create function public.festival_lookup_respond(p_token_hash text,p_id uuid,p_accept boolean)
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
    update public.festival_registrations set email_verification_state='verified',email_verified_at=now(),verification_expires_at=null where id=p_id;
  end if;
  return true;
end $$;
revoke all on function public.festival_lookup_respond(text,uuid,boolean) from public,anon,authenticated,service_role;
grant execute on function public.festival_lookup_respond(text,uuid,boolean) to service_role;

create function public.festival_lookup_card(p_token_hash text,p_id uuid)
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
    'schedule',(select jsonb_build_object('date',day->>'date','time',item->>'time','venue',item->>'venue')
      from jsonb_array_elements(coalesce(f.data->'schedule','[]'::jsonb)) day
      cross join lateral jsonb_array_elements(coalesce(day->'items','[]'::jsonb)) item
      where item->>'segmentSlug'=leader.segment_slug limit 1),
    'members',(select jsonb_agg(jsonb_build_object('name',m.participant_name,'institution',m.institution,'grade',m.grade,'category',m.category,'number',m.registration_number)
      order by case when m.id=leader_id then 0 else 1 end,m.created_at,m.id)
      from public.festival_registrations m where m.id=leader_id or m.group_id=leader_id)) into answer
  from public.festival_registrations leader join public.festivals f on f.id=leader.festival_id where leader.id=leader_id;
  return answer;
end $$;
revoke all on function public.festival_lookup_card(text,uuid) from public,anon,authenticated,service_role;
grant execute on function public.festival_lookup_card(text,uuid) to service_role;

commit;
