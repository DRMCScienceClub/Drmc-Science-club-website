begin;

-- One Send Money payment belongs to the online registration leader (or team).
alter table public.festival_registrations
  add column bkash_transaction_id text
  check (bkash_transaction_id is null or bkash_transaction_id ~ '^[A-Z0-9]{6,32}$');
grant select (bkash_transaction_id) on public.festival_registrations to authenticated;

create function public.segment_requires_bkash(p_fee text)
returns boolean language sql immutable set search_path='' as $$
  select btrim(coalesce(p_fee,'')) <> ''
    and btrim(p_fee) !~* '^free$'
    and btrim(p_fee) !~* '^(BDT[[:space:]]*)?0+(\.0+)?$'
$$;
revoke all on function public.segment_requires_bkash(text) from public,anon,authenticated,service_role;

-- Keep the existing registration checks and pending roster workflow intact.
alter function public.create_pending_festival_registration(uuid,text,text,text,text,jsonb,text,jsonb)
  rename to create_pending_festival_registration_before_bkash;
create function public.create_pending_festival_registration(p_request uuid,p_payload_hash text,
  p_festival text,p_segment text,p_team text,p_members jsonb,p_rate_key text,p_refs jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare fee text; transaction_id text;
begin
  select s->>'fee' into fee from public.festivals f
    cross join lateral jsonb_array_elements(coalesce(f.data->'segments','[]'::jsonb)) s
    where f.slug=p_festival and s->>'slug'=p_segment limit 1;
  transaction_id:=p_members->0->>'bkashTransactionId';
  if public.segment_requires_bkash(fee) then
    if transaction_id is null or transaction_id !~ '^[A-Z0-9]{6,32}$'
      then raise exception 'bkash_transaction_required'; end if;
  elsif nullif(transaction_id,'') is not null then
    raise exception 'bkash_transaction_not_applicable';
  end if;
  return public.create_pending_festival_registration_before_bkash(
    p_request,p_payload_hash,p_festival,p_segment,p_team,p_members,p_rate_key,p_refs);
end $$;
revoke all on function public.create_pending_festival_registration(uuid,text,text,text,text,jsonb,text,jsonb)
  from public,anon,authenticated,service_role;
grant execute on function public.create_pending_festival_registration(uuid,text,text,text,text,jsonb,text,jsonb)
  to service_role;
revoke all on function public.create_pending_festival_registration_before_bkash(uuid,text,text,text,text,jsonb,text,jsonb)
  from public,anon,authenticated,service_role;

-- Finalization reads the same leader field from the verified pending roster.
alter function public.register_festival_roster(text,text,text,uuid,text,jsonb)
  rename to register_festival_roster_before_bkash;
create function public.register_festival_roster(p_festival text,p_segment text,p_team text,
  p_request uuid,p_rate_key text,p_members jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare fee text; transaction_id text; receipt uuid;
begin
  select s->>'fee' into fee from public.festivals f
    cross join lateral jsonb_array_elements(coalesce(f.data->'segments','[]'::jsonb)) s
    where f.slug=p_festival and s->>'slug'=p_segment limit 1;
  transaction_id:=p_members->0->>'bkashTransactionId';
  if public.segment_requires_bkash(fee) then
    if transaction_id is null or transaction_id !~ '^[A-Z0-9]{6,32}$'
      then raise exception 'bkash_transaction_required'; end if;
  elsif nullif(transaction_id,'') is not null then
    raise exception 'bkash_transaction_not_applicable';
  end if;
  receipt:=public.register_festival_roster_before_bkash(
    p_festival,p_segment,p_team,p_request,p_rate_key,p_members);
  update public.festival_registrations set bkash_transaction_id=transaction_id where id=receipt;
  return receipt;
end $$;
revoke all on function public.register_festival_roster(text,text,text,uuid,text,jsonb)
  from public,anon,authenticated,service_role;
grant execute on function public.register_festival_roster(text,text,text,uuid,text,jsonb)
  to service_role;
revoke all on function public.register_festival_roster_before_bkash(text,text,text,uuid,text,jsonb)
  from public,anon,authenticated,service_role;

commit;
