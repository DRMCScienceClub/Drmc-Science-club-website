-- Apply migration 019 first. Run on disposable/staging Supabase; all fixtures roll back.
begin;
do $$ begin
  if has_table_privilege('anon','public.festival_lookup_challenges','select')
    or has_table_privilege('authenticated','public.festival_lookup_grants','select')
    or has_function_privilege('anon','public.festival_lookup_rows(text,text)','execute')
    or has_function_privilege('authenticated','public.festival_lookup_card(text,uuid)','execute')
    or has_function_privilege('authenticated','public.my_festival_registrations(text)','execute')
    then raise exception 'Lookup role privileges are too broad'; end if;
end $$;
set local role service_role;
do $$
declare email text:='lookup-fixture@example.invalid'; email_key text:=repeat('a',64);
  ip_key text:=repeat('b',64); token text:=repeat('c',64); answer jsonb;
begin
  if not public.request_festival_lookup(email,email_key,ip_key,repeat('d',64)) then raise exception 'Initial request failed'; end if;
  if public.request_festival_lookup(email,email_key,ip_key,repeat('e',64)) then raise exception 'Resend cooldown failed'; end if;
  if public.verify_festival_lookup(email_key,repeat('e',64),token) then raise exception 'Invalid code accepted'; end if;
  if not public.verify_festival_lookup(email_key,repeat('d',64),token) then raise exception 'Valid code rejected'; end if;
  if public.verify_festival_lookup(email_key,repeat('d',64),repeat('f',64)) then raise exception 'Code reused'; end if;
  if public.festival_lookup_email(token)<>email then raise exception 'Grant email mismatch'; end if;
  answer:=public.festival_lookup_rows(token,null);
  if answer<>'[]'::jsonb then raise exception 'Empty lookup disclosed records'; end if;
  if public.festival_lookup_card(token,gen_random_uuid()) is not null then raise exception 'Unowned card visible'; end if;
  insert into public.festival_lookup_grants(token_hash,email,expires_at)
    values(repeat('0',64),email,now()-interval '1 second');
  if public.festival_lookup_email(repeat('0',64)) is not null then raise exception 'Expired grant accepted'; end if;
  if not public.request_festival_lookup('expired@example.invalid',repeat('1',64),repeat('2',64),repeat('3',64))
    then raise exception 'Expiry fixture request failed'; end if;
  update public.festival_lookup_challenges set expires_at=now()-interval '1 second'
    where festival_lookup_challenges.email_key=repeat('1',64);
  if public.verify_festival_lookup(repeat('1',64),repeat('3',64),repeat('4',64)) then raise exception 'Expired code accepted'; end if;
  -- After the cooldown, a fresh code replaces the expired one for the same email.
  update public.festival_lookup_challenges set created_at=now()-interval '61 seconds'
    where festival_lookup_challenges.email_key=repeat('1',64);
  if not public.request_festival_lookup('expired@example.invalid',repeat('1',64),repeat('2',64),repeat('a',64))
    then raise exception 'Expired-code resend failed'; end if;
  if public.verify_festival_lookup(repeat('1',64),repeat('3',64),repeat('4',64))
    then raise exception 'Old code accepted after resend'; end if;
  if not public.verify_festival_lookup(repeat('1',64),repeat('a',64),repeat('4',64))
    then raise exception 'Resent code rejected'; end if;
  if public.verify_festival_lookup(repeat('1',64),repeat('a',64),repeat('0',64))
    then raise exception 'Resent code reused'; end if;
  update public.festival_lookup_challenges set created_at=now()-interval '61 seconds'
    where festival_lookup_challenges.email_key=repeat('1',64);
  if not public.request_festival_lookup('expired@example.invalid',repeat('1',64),repeat('2',64),repeat('b',64))
    then raise exception 'Second lookup resend failed'; end if;
  if public.verify_festival_lookup(repeat('1',64),repeat('a',64),repeat('0',64))
    then raise exception 'Prior resent lookup code accepted'; end if;
  if not public.verify_festival_lookup(repeat('1',64),repeat('b',64),repeat('9',64))
    then raise exception 'Second resent lookup code rejected'; end if;
  if not public.request_festival_lookup('attempts@example.invalid',repeat('5',64),repeat('6',64),repeat('7',64))
    then raise exception 'Attempt-limit fixture request failed'; end if;
  for i in 1..5 loop
    if public.verify_festival_lookup(repeat('5',64),repeat('8',64),repeat('9',64)) then raise exception 'Wrong code accepted'; end if;
  end loop;
  if public.verify_festival_lookup(repeat('5',64),repeat('7',64),repeat('9',64)) then raise exception 'Attempt limit bypassed'; end if;
end $$;
reset role;
rollback;
