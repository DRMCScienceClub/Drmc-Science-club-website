-- Run after migration 013 on a disposable database. Everything rolls back.
begin;
insert into public.festivals(title,slug,status,published_at,registration_status,data)
values ('Registration rules fixture','registration-rules-fixture','published',now(),'open',
'{"segments":[{"slug":"single","registrationMode":"individual","eligibleClasses":["1","University"],"categoryRules":[{"name":"Senior","classes":["1"]},{"name":"Junior","classes":["University"]}]},{"slug":"team","registrationMode":"team","minMembers":2,"maxMembers":3,"allowMixedClasses":true,"eligibleClasses":["1","University"],"categoryRules":[]}]}');
do $$ begin
  if has_table_privilege('anon','public.festival_registrations','select') or
    has_function_privilege('anon','public.festival_registration_number(uuid)','execute') or
    has_function_privilege('anon','public.festival_registration_roster_numbers(uuid)','execute') then
    raise exception 'Anonymous registration data access'; end if;
end $$;
set local role service_role;
do $$
declare request uuid := gen_random_uuid(); receipt uuid; again uuid; value text;
  member jsonb := jsonb_build_array(jsonb_build_object('name','Fixture Student','institution','Fixture School','grade','1','category','Senior','email','','identity',repeat('a',64)));
  team jsonb := jsonb_build_array(
    jsonb_build_object('name','Fixture Leader','institution','Fixture School','grade','1','category','','email','','identity',repeat('b',64)),
    jsonb_build_object('name','Fixture Member','institution','Fixture University','grade','University','category','','email','','identity',repeat('c',64)));
begin
  receipt := public.register_festival_roster('registration-rules-fixture','single','',request,repeat('d',64),member);
  again := public.register_festival_roster('registration-rules-fixture','single','',request,repeat('d',64),member);
  if receipt is distinct from again then raise exception 'Retry changed receipt'; end if;
  value := public.festival_registration_number(receipt);
  if value !~ '^SC01S[0-9]{8}$' then raise exception 'Unexpected readable number: %',value; end if;
  receipt := public.register_festival_roster('registration-rules-fixture','team','Fixture Team',gen_random_uuid(),repeat('d',64),team);
  if jsonb_array_length(public.festival_registration_roster_numbers(receipt))<>2 then
    raise exception 'Team receipt omitted a member number'; end if;
  begin
    perform public.register_festival_roster('registration-rules-fixture','single','',gen_random_uuid(),repeat('d',64),
      jsonb_build_array(jsonb_build_object('name','Invalid Student','institution','Fixture School','grade','University','category','Senior','email','','identity',repeat('e',64))));
    raise exception 'Invalid category was accepted';
  exception when raise_exception then if sqlerrm<>'invalid_eligibility' then raise; end if;
  end;
end $$;
reset role;
do $$ begin
  if (select count(distinct registration_number) from public.festival_registrations
      where festival_id=(select id from public.festivals where slug='registration-rules-fixture')
      and team_name='Fixture Team')<>2 then raise exception 'Team member numbers are not unique'; end if;
end $$;
rollback;
