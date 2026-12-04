begin;
alter table public.festival_registrations
  add column group_id uuid references public.festival_registrations(id),
  add column grade text check (grade ~ '^([1-9]|1[012])$'),
  add column contact_email text check (length(contact_email)<=254 and contact_email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  add column submission_hash text;
grant select (group_id,grade) on public.festival_registrations to authenticated;

-- The existing leader registration path enforces publication, windows, duplicate
-- identity and rate limits. The entire roster commits in the same transaction.
create function public.register_festival_roster(p_festival text,p_segment text,p_team text,
  p_request uuid,p_rate_key text,p_members jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  fest public.festivals%rowtype;
  rules jsonb;
  leader jsonb := p_members->0;
  member jsonb;
  receipt uuid;
  saved_hash text;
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
  if n is null or n not between 1 and 100 or
    (rules->>'registrationMode'='individual' and (n<>1 or p_team<>'')) or
    (rules->>'registrationMode'='team' and (length(trim(p_team)) not between 1 and 100 or
      not coalesce((rules->>'minMembers')::int between 1 and (rules->>'maxMembers')::int
      and (rules->>'maxMembers')::int<=100 and n between (rules->>'minMembers')::int and (rules->>'maxMembers')::int,false)))
    then raise exception 'invalid_roster'; end if;
  for member in select value from jsonb_array_elements(p_members) loop
    if coalesce(member->>'grade','') !~ '^([1-9]|1[012])$' or
      (rules->>'registrationMode'='team' and rules->>'sameInstitution'='true' and lower(member->>'institution')<>lower(leader->>'institution'))
      then raise exception 'invalid_roster'; end if;
  end loop;
  receipt := public.register_festival_participant_v2(p_festival,p_segment,leader->>'name',leader->>'institution',
    leader->>'identity',p_request,p_rate_key,leader->>'person',p_team);
  if receipt is null then raise exception 'duplicate_member'; end if;
  update public.festival_registrations set submission_hash=fingerprint,grade=leader->>'grade',
    contact_email=nullif(leader->>'email',''),group_id=case when rules->>'registrationMode'='team' then receipt end where id=receipt;
  insert into public.festival_registrations(festival_id,segment_slug,category,participant_name,institution,
    identity_key,request_id,source,participant_key,team_name,group_id,grade,contact_email)
  select fest.id,p_segment,coalesce(rules->>'category',''),m->>'name',m->>'institution',m->>'identity',
    gen_random_uuid(),'online',m->>'person',p_team,receipt,m->>'grade',nullif(m->>'email','')
    from jsonb_array_elements(p_members) with ordinality as members(m,pos) where pos>1;
  return receipt;
exception when unique_violation then raise exception 'duplicate_member';
end $$;
revoke all on function public.register_festival_roster(text,text,text,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.register_festival_roster(text,text,text,uuid,text,jsonb) to service_role;
commit;
