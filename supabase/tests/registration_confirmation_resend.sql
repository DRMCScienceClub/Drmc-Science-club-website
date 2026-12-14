-- Run after migration 023 in a disposable/staging database. All fixtures roll back.
begin;

with festival as (
  insert into public.festivals (title,slug,status,published_at,registration_status,data)
  values ('Confirmation resend fixture','confirmation-resend-fixture','published',now(),'open',
    '{"segments":[{"slug":"test","title":"Test"}]}') returning id
)
insert into public.festival_registrations (
  festival_id,segment_slug,category,participant_name,institution,identity_key,
  request_id,source,grade,contact_email,contact_phone,confirmation_ref_hash
)
select id,'test','Junior','Fixture Participant','Fixture School',repeat('a',64),
  gen_random_uuid(),'online','7','confirmation-resend@example.invalid',
  '+8801700000000',repeat('b',64) from festival;

do $$
declare first jsonb; renewed jsonb; latest jsonb; result text; registration_id uuid;
begin
  select id into registration_id from public.festival_registrations
    where confirmation_ref_hash=repeat('b',64);
  first:=public.issue_festival_confirmation(repeat('b',64),repeat('1',64),repeat('2',64));
  if first->>'state'<>'ready' then raise exception 'Initial confirmation code was not issued'; end if;
  if not public.mark_festival_confirmation_delivery((first->>'challengeId')::uuid,true)
    then raise exception 'Initial delivery could not be marked'; end if;

  -- A code expires at the exact server timestamp; it cannot change the place.
  update public.festival_confirmation_challenges set expires_at=now(),
    created_at=now()-interval '61 seconds' where id=(first->>'challengeId')::uuid;
  result:=public.confirm_festival_registration(repeat('b',64),repeat('1',64),repeat('3',64));
  if result<>'expired' then raise exception 'Code at expiry boundary was accepted'; end if;
  if (select email_verification_state from public.festival_registrations where id=registration_id)<>'pending'
    then raise exception 'Expired code changed participation state'; end if;

  renewed:=public.issue_festival_confirmation(repeat('b',64),repeat('4',64),repeat('2',64));
  if renewed->>'state'<>'ready' or renewed->>'challengeId'=first->>'challengeId'
    then raise exception 'Resend did not create a new challenge'; end if;
  if not public.mark_festival_confirmation_delivery((renewed->>'challengeId')::uuid,true)
    then raise exception 'Renewed delivery could not be marked'; end if;
  result:=public.confirm_festival_registration(repeat('b',64),repeat('1',64),repeat('5',64));
  if result<>'invalid' then raise exception 'Old code was accepted after resend'; end if;
  latest:=public.issue_festival_confirmation(repeat('b',64),repeat('7',64),repeat('2',64));
  if latest->>'state'<>'cooldown' then raise exception 'Repeated resend bypassed cooldown'; end if;
  update public.festival_confirmation_challenges set created_at=now()-interval '61 seconds'
    where id=(renewed->>'challengeId')::uuid;
  latest:=public.issue_festival_confirmation(repeat('b',64),repeat('7',64),repeat('2',64));
  if latest->>'state'<>'ready' then raise exception 'Second resend failed after cooldown'; end if;
  if not public.mark_festival_confirmation_delivery((latest->>'challengeId')::uuid,true)
    then raise exception 'Second resend delivery could not be marked'; end if;
  result:=public.confirm_festival_registration(repeat('b',64),repeat('4',64),repeat('6',64));
  if result<>'invalid' then raise exception 'Previous resent code was accepted'; end if;
  result:=public.confirm_festival_registration(repeat('b',64),repeat('7',64),repeat('8',64));
  if result<>'confirmed' then raise exception 'Latest resent code was rejected'; end if;
  if (select count(*) from public.festival_registrations where id=registration_id)<>1
    or (select participation_accepted_at from public.festival_registrations where id=registration_id) is null
    then raise exception 'Resend duplicated or failed to confirm registration'; end if;
  latest:=public.issue_festival_confirmation(repeat('b',64),repeat('9',64),repeat('2',64));
  if latest->>'state'<>'unavailable'
    then raise exception 'Confirmed registration issued another code'; end if;
end $$;

rollback;
