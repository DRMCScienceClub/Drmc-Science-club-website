-- Disposable local/staging database after 009. Roll back all synthetic fixtures.
begin;
insert into public.festivals(title,slug,status,published_at,registration_status,data)
values ('Registration test','stage-two-registration-test','published',now(),'open',
        '{"segments":[{"slug":"quiz","category":"Junior"}]}');
do $$
declare
  signature text := 'public.register_festival_participant(text,text,text,text,text,uuid,text)';
begin
  if has_function_privilege('anon',signature,'execute')
    or has_function_privilege('authenticated',signature,'execute')
    or has_table_privilege('anon','public.festival_registrations','select')
    or has_table_privilege('authenticated','public.festival_registrations','select') then
    raise exception 'Unexpected participant access';
  end if;
end $$;
set local role service_role;
do $$
declare
  request uuid := gen_random_uuid();
  first_id uuid;
  retry_id uuid;
begin
  first_id := public.register_festival_participant('stage-two-registration-test','quiz','Test Student','Test School',repeat('a',64),request,repeat('b',64));
  retry_id := public.register_festival_participant('stage-two-registration-test','quiz','Test Student','Test School',repeat('a',64),request,repeat('b',64));
  if first_id is null or retry_id is distinct from first_id then raise exception 'Retry failed'; end if;
  if public.register_festival_participant('stage-two-registration-test','quiz','Test Student','Test School',repeat('a',64),gen_random_uuid(),repeat('b',64)) is not null then
    raise exception 'Duplicate registration accepted';
  end if;
  begin
    perform public.register_festival_participant('stage-two-registration-test','missing','Test Student','Test School',repeat('a',64),request,repeat('b',64));
    raise exception 'Unknown segment accepted';
  exception when raise_exception then
    if sqlerrm <> 'registration_unavailable' then raise; end if;
  end;
end $$;
reset role;
rollback;
