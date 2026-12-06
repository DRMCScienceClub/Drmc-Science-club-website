-- Run after migration 016 on a disposable/staging database. Rolls back.
begin;
insert into public.festivals(title,slug,status,published_at,registration_status,data)
values ('Email fixture A','email-fixture-a','published',now(),'open',
  '{"segments":[{"slug":"one","registrationMode":"team","minMembers":2,"maxMembers":2,"eligibleClasses":["7"],"categoryRules":[]},{"slug":"two","registrationMode":"individual","eligibleClasses":["7"],"categoryRules":[]}]}'),
  ('Email fixture B','email-fixture-b','published',now(),'open',
  '{"segments":[{"slug":"one","registrationMode":"individual","eligibleClasses":["7"],"categoryRules":[]}]}');

do $$ begin
  if has_table_privilege('anon','public.festival_registrations','select') or
    has_function_privilege('anon','public.my_festival_registrations(text)','execute') or
    has_function_privilege('anon','public.my_festival_registration_card(uuid)','execute') then
    raise exception 'Anonymous registration access'; end if;
end $$;

set local role service_role;
do $$
declare receipt uuid; request uuid:=gen_random_uuid(); roster jsonb;
begin
  roster:=jsonb_build_array(
    jsonb_build_object('name','Fixture Leader','institution','School A','grade','7','category','','email','Leader@example.com','identity',repeat('a',64),'person',repeat('b',64)),
    jsonb_build_object('name','Fixture Member','institution','School B','grade','7','category','','email','member@example.com','identity',repeat('c',64),'person',repeat('d',64)));
  receipt:=public.register_festival_roster('email-fixture-a','one','Fixture Team',request,repeat('e',64),roster);
  if public.register_festival_roster('email-fixture-a','one','Fixture Team',request,repeat('e',64),roster)<>receipt
    then raise exception 'Successful retry did not return receipt'; end if;
  if (select count(*) from public.festival_registrations where group_id=receipt)<>2
    then raise exception 'Team was not saved together'; end if;
  begin
    perform public.register_festival_roster('email-fixture-a','one','Second Team',gen_random_uuid(),repeat('f',64),
      jsonb_build_array(jsonb_build_object('name','Other Leader','institution','School C','grade','7','category','','email','other@example.com','identity',repeat('1',64)),
        jsonb_build_object('name','Already Member','institution','School D','grade','7','category','','email','MEMBER@example.com','identity',repeat('2',64))));
    raise exception 'Existing team member email was accepted';
  exception when raise_exception then if sqlerrm<>'email_already_registered_2' then raise; end if; end;
  if exists(select 1 from public.festival_registrations where team_name='Second Team')
    then raise exception 'Conflicting team was partly saved'; end if;
  begin
    perform public.register_festival_roster('email-fixture-a','one','Duplicate Team',gen_random_uuid(),repeat('f',64),
      jsonb_build_array(jsonb_build_object('email','dupe@example.com'),jsonb_build_object('email','DUPE@example.com')));
    raise exception 'Duplicate roster email accepted';
  exception when raise_exception then if sqlerrm<>'duplicate_roster_email_2' then raise; end if; end;
  perform public.register_festival_roster('email-fixture-a','two','',gen_random_uuid(),repeat('1',64),
    jsonb_build_array(jsonb_build_object('name','Fixture Member','institution','School B','grade','7','category','','email','member@example.com','identity',repeat('3',64),'person',repeat('4',64))));
  perform public.register_festival_roster('email-fixture-b','one','',gen_random_uuid(),repeat('2',64),
    jsonb_build_array(jsonb_build_object('name','Fixture Member','institution','School B','grade','7','category','','email','member@example.com','identity',repeat('5',64),'person',repeat('6',64))));
end $$;
reset role;
rollback;
