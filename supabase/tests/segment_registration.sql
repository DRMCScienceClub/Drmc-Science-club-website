-- Synthetic local/staging test after migration 012.
begin;
insert into public.festivals(title,slug,status,published_at,registration_status,data)
values ('Roster fixture','roster-fixture','published',now(),'open',
'{"segments":[{"slug":"quiz","registrationMode":"team","minMembers":2,"maxMembers":3}]}');
set local role service_role;
do $$
declare
  roster jsonb := jsonb_build_array(
    jsonb_build_object('name','Fixture leader','institution','College A','grade','9','email','','identity',repeat('a',64)),
    jsonb_build_object('name','Fixture member','institution','College B','grade','10','email','','identity',repeat('b',64)));
  request_id uuid := gen_random_uuid();
  receipt uuid;
begin
  receipt := public.register_festival_roster('roster-fixture','quiz','Fixture team',request_id,repeat('e',64),roster);
  if receipt is null or receipt is distinct from public.register_festival_roster('roster-fixture','quiz','Fixture team',request_id,repeat('e',64),roster)
    then raise exception 'Retry did not return the original registration ID'; end if;
  begin
    perform public.register_festival_roster('roster-fixture','quiz','Fixture team',gen_random_uuid(),repeat('e',64),roster-1);
    raise exception 'Undersized team accepted';
  exception when raise_exception then
    if sqlerrm <> 'invalid_roster' then raise; end if;
  end;
end $$;
reset role;
do $$ begin
  if (select count(*) from public.festival_registrations where festival_id=(select id from public.festivals where slug='roster-fixture') and group_id is not null and contact_email is null) <> 2 then
    raise exception 'Expected two members including the leader'; end if;
end $$;
rollback;
