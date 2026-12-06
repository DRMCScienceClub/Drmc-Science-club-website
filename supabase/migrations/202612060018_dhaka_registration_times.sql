begin;

-- Date/time values without an offset came from the admin's Dhaka-local clock.
-- Explicit offsets and UTC values retain their exact instant.
create function public.festival_registration_instant(p_value text)
returns timestamptz language plpgsql stable set search_path='' as $$
declare value text:=nullif(btrim(p_value),'');
begin
  if value is null then return null; end if;
  if value ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$' then
    return value::timestamp at time zone 'Asia/Dhaka';
  end if;
  if value ~ '^\d{4}-\d{2}-\d{2}$' then
    return value::date::timestamp at time zone 'Asia/Dhaka';
  end if;
  return value::timestamptz;
end $$;
revoke all on function public.festival_registration_instant(text) from public,anon,authenticated,service_role;

-- Preserve the existing publication, rate limit, identity and retry checks.
-- Only the interpretation of registration dates changes.
create or replace function public.register_festival_participant(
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
    and (public.festival_registration_instant(data#>>'{registration,opensAt}') is null
      or now()>=public.festival_registration_instant(data#>>'{registration,opensAt}'))
    and (public.festival_registration_instant(data#>>'{registration,closesAt}') is null
      or now()<public.festival_registration_instant(data#>>'{registration,closesAt}'))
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

commit;
