begin;

-- Existing registrations remain nullable. Numbers are text so the leading zero
-- and international prefix survive storage unchanged.
alter table public.festival_registrations add column contact_phone text;
alter table public.festival_registrations add constraint festival_registration_contact_phone_format
  check (contact_phone is null or contact_phone ~ '^\+8801[3-9][0-9]{8}$');
grant select (contact_phone) on public.festival_registrations to authenticated;

-- Trusted RPCs validate the required leader number. This trigger also
-- prevents a direct/legacy writer from creating a new leader without one.
create function public.require_new_registration_phone() returns trigger
language plpgsql security definer set search_path='' as $$
declare saved public.festival_registrations%rowtype;
begin
  select * into saved from public.festival_registrations where id=new.id;
  if found and (saved.group_id is null or saved.group_id=saved.id)
    and saved.contact_phone is null then raise exception 'contact_phone_required'; end if;
  return null;
end $$;
create constraint trigger festival_registration_phone_required
  after insert on public.festival_registrations deferrable initially deferred
  for each row execute function public.require_new_registration_phone();

-- Keep all prior roster checks, rate limits, request idempotency and email
-- claims. Phone numbers never participate in identity or uniqueness.
alter function public.register_festival_roster(text,text,text,uuid,text,jsonb)
  rename to register_festival_roster_before_phone;
create function public.register_festival_roster(p_festival text,p_segment text,p_team text,
  p_request uuid,p_rate_key text,p_members jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare receipt uuid; member jsonb; phone text; position integer := 0; changed integer;
begin
  if jsonb_typeof(p_members)<>'array' or jsonb_array_length(p_members) not between 1 and 100
    then raise exception 'invalid_roster'; end if;
  for member in select value from jsonb_array_elements(p_members) loop
    position:=position+1;
    phone:=regexp_replace(btrim(coalesce(member->>'phone','')),'[[:space:]-]','','g');
    if (position=1 or phone<>'') and phone !~ '^(\+8801[3-9][0-9]{8}|01[3-9][0-9]{8})$'
      then raise exception 'invalid_contact_phone_%',position; end if;
  end loop;
  receipt:=public.register_festival_roster_before_phone(p_festival,p_segment,p_team,p_request,p_rate_key,p_members);
  position:=0;
  for member in select value from jsonb_array_elements(p_members) loop
    position:=position+1;
    phone:=regexp_replace(btrim(coalesce(member->>'phone','')),'[[:space:]-]','','g');
    if phone like '01%' then phone:='+88'||phone; end if;
    if position=1 then
      update public.festival_registrations set contact_phone=phone where id=receipt;
    else
      update public.festival_registrations set contact_phone=nullif(phone,'')
        where group_id=receipt and lower(contact_email)=lower(btrim(member->>'email'));
    end if;
    get diagnostics changed=row_count;
    if changed<>1 then raise exception 'invalid_roster'; end if;
  end loop;
  return receipt;
end $$;
revoke all on function public.register_festival_roster_before_phone(text,text,text,uuid,text,jsonb)
  from public,anon,authenticated,service_role;
revoke all on function public.register_festival_roster(text,text,text,uuid,text,jsonb)
  from public,anon,authenticated,service_role;
grant execute on function public.register_festival_roster(text,text,text,uuid,text,jsonb) to service_role;

-- Admin handwritten entry still uses its existing validation and duplicate
-- checks; the new signature adds the required phone after the insert.
create function public.transcribe_festival_registration_v2(p_festival uuid,p_segment text,p_name text,
  p_institution text,p_team text,p_sheet text,p_serial integer,p_confirm boolean,p_grade text,
  p_category text,p_email text,p_phone text)
returns uuid language plpgsql security definer set search_path='' as $$
declare receipt uuid; phone text := regexp_replace(btrim(coalesce(p_phone,'')),'[[:space:]-]','','g');
begin
  if coalesce(public.current_admin_role()::text,'') not in ('editor','super_admin')
    then raise insufficient_privilege; end if;
  if phone !~ '^(\+8801[3-9][0-9]{8}|01[3-9][0-9]{8})$'
    then raise exception 'invalid_contact_phone'; end if;
  if phone like '01%' then phone:='+88'||phone; end if;
  receipt:=public.transcribe_festival_registration_v2(p_festival,p_segment,p_name,p_institution,p_team,
    p_sheet,p_serial,p_confirm,p_grade,p_category,p_email);
  update public.festival_registrations set contact_phone=phone where id=receipt;
  return receipt;
end $$;
revoke all on function public.transcribe_festival_registration_v2(uuid,text,text,text,text,text,integer,boolean,text,text,text,text)
  from public,anon,authenticated,service_role;
grant execute on function public.transcribe_festival_registration_v2(uuid,text,text,text,text,text,integer,boolean,text,text,text,text)
  to authenticated;

-- Corrections are limited to authorized registration editors. NULL remains
-- allowed for historical rows that never had a number recorded.
create function public.update_festival_registration_phone(p_id uuid,p_phone text)
returns boolean language plpgsql security definer set search_path='' as $$
declare phone text := regexp_replace(btrim(coalesce(p_phone,'')),'[[:space:]-]','','g');
begin
  if coalesce(public.current_admin_role()::text,'') not in ('editor','super_admin')
    then raise insufficient_privilege; end if;
  if phone !~ '^(\+8801[3-9][0-9]{8}|01[3-9][0-9]{8})$'
    then raise exception 'invalid_contact_phone'; end if;
  if phone like '01%' then phone:='+88'||phone; end if;
  update public.festival_registrations set contact_phone=phone where id=p_id;
  return found;
end $$;
revoke all on function public.update_festival_registration_phone(uuid,text)
  from public,anon,authenticated,service_role;
grant execute on function public.update_festival_registration_phone(uuid,text) to authenticated;

commit;
