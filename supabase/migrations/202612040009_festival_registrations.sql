begin;
create table public.festival_registrations (
  id uuid primary key default gen_random_uuid(),
  festival_id uuid not null references public.festivals(id) on delete restrict,
  segment_slug text not null,
  category text not null,
  participant_name text not null check (length(participant_name) between 2 and 120),
  institution text not null check (length(institution) between 2 and 180),
  identity_key text not null check (identity_key ~ '^[a-f0-9]{64}$'),
  request_id uuid not null unique,
  source text not null check (source in ('online','on_spot')),
  created_at timestamptz not null default now(),
  unique (festival_id, segment_slug, identity_key)
);
alter table public.festival_registrations enable row level security;
revoke all on public.festival_registrations from public, anon, authenticated, service_role;
-- All access in this stage is via the validated owner-executed registration function.
create function public.register_festival_participant(
  p_festival text, p_segment text, p_name text, p_institution text,
  p_identity_key text, p_request_id uuid, p_rate_key text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  festival public.festivals%rowtype;
  item jsonb;
  receipt uuid;
begin
  select * into festival from public.festivals where slug=p_festival
    and status='published' and published_at<=now() and registration_status='open'
    and coalesce(data#>>'{registration,href}','')=''
    and (nullif(data#>>'{registration,opensAt}','')::timestamptz is null or now()>=nullif(data#>>'{registration,opensAt}','')::timestamptz)
    and (nullif(data#>>'{registration,closesAt}','')::timestamptz is null or now()<nullif(data#>>'{registration,closesAt}','')::timestamptz)
    for share;
  select s into item from jsonb_array_elements(festival.data->'segments') s where s->>'slug'=p_segment;
  if item is null then raise exception 'registration_unavailable'; end if;
  select id into receipt from public.festival_registrations where request_id=p_request_id
    and festival_id=festival.id and segment_slug=p_segment and identity_key=p_identity_key;
  if found then return receipt; end if;
  perform public.consume_submission_rate_limit('join',p_rate_key);
  insert into public.festival_registrations(festival_id,segment_slug,category,participant_name,institution,identity_key,request_id,source)
    values(festival.id,p_segment,coalesce(item->>'category',''),p_name,p_institution,p_identity_key,p_request_id,'online')
    on conflict do nothing returning id into receipt;
  if receipt is null then
    select id into receipt from public.festival_registrations where request_id=p_request_id
      and festival_id=festival.id and segment_slug=p_segment and identity_key=p_identity_key;
  end if;
  return receipt;
end $$;
revoke all on function public.register_festival_participant(text,text,text,text,text,uuid,text) from public,anon,authenticated;
grant execute on function public.register_festival_participant(text,text,text,text,text,uuid,text) to service_role;
commit;
