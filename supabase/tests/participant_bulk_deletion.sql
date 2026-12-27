-- Disposable local/staging database only. Synthetic fixtures roll back.
begin;
do $$
declare account uuid; role_name text; festival uuid;
begin
 foreach role_name in array array['editor','executive_admin','super_admin','contributor'] loop
   account:=gen_random_uuid();insert into auth.users(id,email) values(account,'bulk-delete-'||role_name||'@example.invalid');
   update public.profiles set role=role_name::public.app_role,is_active=true where id=account;
   perform set_config('test.bulk_'||role_name,account::text,true);
 end loop;
 insert into public.festivals(title,slug,status,published_at,registration_status,data)
 values('Synthetic bulk deletion festival','synthetic-bulk-delete','published',now(),'open',
 '{"status":"upcoming","segments":[{"slug":"quiz","title":"Quiz","registrationMode":"individual","eligibleClasses":["3","4","5"],"categoryRules":[{"name":"Primary","classes":["3","4","5"]}]},{"slug":"team","title":"Team","registrationMode":"team","minMembers":2,"maxMembers":3,"allowMixedClasses":true,"eligibleClasses":["3","4","5"],"categoryRules":[{"name":"Primary","classes":["3","4","5"]}]}]}') returning id into festival;
 perform set_config('test.bulk_festival',festival::text,true);
end $$;
set local role authenticated;
do $$
declare role_name text; first_id uuid; second_id uuid; team_id uuid; teammate uuid; expected uuid[]; answer jsonb;
 roster jsonb:='[{"name":"Synthetic Student","institution":"Synthetic School","grade":"3","category":"Primary","email":"admin@gmail.com","phone":"01999999999"}]';
begin
 foreach role_name in array array['editor','executive_admin','super_admin'] loop
   perform set_config('request.jwt.claim.sub',current_setting('test.bulk_'||role_name),true);
   first_id:=public.create_admin_test_registration(gen_random_uuid(),current_setting('test.bulk_festival')::uuid,'quiz','','',roster);
   second_id:=public.create_admin_test_registration(gen_random_uuid(),current_setting('test.bulk_festival')::uuid,'quiz','','',roster);
   answer:=public.delete_festival_participants_bulk(array[first_id,second_id],array[first_id,second_id]);
   if answer->>'testCount'<>'2' or answer->>'realCount'<>'0' or jsonb_array_length(answer->'deletedIds')<>2 then raise exception 'Incorrect bulk delete count'; end if;
   if exists(select 1 from public.festival_registrations where id in(first_id,second_id)) then raise exception 'Bulk tests remain'; end if;
 end loop;
 perform set_config('request.jwt.claim.sub',current_setting('test.bulk_editor'),true);
 team_id:=public.create_admin_test_registration(gen_random_uuid(),current_setting('test.bulk_festival')::uuid,'team','Synthetic Team','',roster||jsonb_build_array((roster->0)||'{"name":"Second Student"}'::jsonb));
 select id into teammate from public.festival_registrations where group_id=team_id and id<>team_id;
 begin
   perform public.delete_festival_participants_bulk(array[teammate],array[teammate]);
   raise exception 'Unconfirmed teammate expansion allowed';
 exception when raise_exception then if sqlerrm<>'participant_selection_changed' then raise; end if; end;
 if (select count(*) from public.festival_registrations where group_id=team_id)<>2 then raise exception 'Stale selection partially deleted'; end if;
 answer:=public.delete_festival_participants_bulk(array[teammate,team_id,teammate],array[teammate,team_id]);
 if answer->>'testCount'<>'2' or jsonb_array_length(answer->'deletedIds')<>2 then raise exception 'Team selection duplicated counts'; end if;
 first_id:=public.create_admin_test_registration(gen_random_uuid(),current_setting('test.bulk_festival')::uuid,'quiz','','',roster);
 perform set_config('test.bulk_test_id',first_id::text,true);
 perform set_config('request.jwt.claim.sub',current_setting('test.bulk_contributor'),true);
 begin
   perform public.delete_festival_participants_bulk(array[first_id],array[first_id]);raise exception 'Contributor deletion permitted';
 exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claim.sub','',true);
 begin
   perform public.delete_festival_participants_bulk(array[first_id],array[first_id]);raise exception 'Unauthenticated deletion permitted';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$
declare real_id uuid; test_id uuid:=current_setting('test.bulk_test_id')::uuid; other_id uuid; request uuid; answer jsonb; role_name text; team_id uuid; teammate uuid; survivor uuid; snapshot_id uuid;
 roster jsonb:='[{"name":"Real Synthetic Student","institution":"Synthetic School","grade":"3","category":"Primary","email":"admin@gmail.com","phone":"01999999999","identity":"ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff","person":"eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee"}]';
begin
 if has_function_privilege('anon','public.delete_festival_participants_bulk(uuid[],uuid[])','EXECUTE') then raise exception 'Anonymous bulk grant'; end if;
 real_id:=public.register_festival_roster('synthetic-bulk-delete','quiz','',gen_random_uuid(),repeat('a',64),roster);
 foreach role_name in array array['editor','executive_admin'] loop
   perform set_config('request.jwt.claim.sub',current_setting('test.bulk_'||role_name),true);
   begin
     perform public.delete_festival_participants_bulk(array[test_id,real_id],array[test_id,real_id]);raise exception 'Editorial real deletion permitted';
   exception when insufficient_privilege then null; end;
 end loop;
 if (select count(*) from public.festival_registrations where id in(test_id,real_id))<>2 then raise exception 'Unauthorized batch partially deleted data'; end if;
 perform set_config('request.jwt.claim.sub',current_setting('test.bulk_super_admin'),true);
 begin
   perform public.delete_festival_participants_bulk(array[test_id,gen_random_uuid()],array[test_id]);raise exception 'Stale request accepted';
 exception when raise_exception then if sqlerrm<>'participant_selection_changed' then raise; end if; end;
 if not exists(select 1 from public.festival_registrations where id=test_id) then raise exception 'Stale batch partially deleted'; end if;
 -- A forced failure on a later test record must roll back earlier deletes and
 -- their per-record audit entries within this same batch.
 other_id:=public.create_admin_test_registration(gen_random_uuid(),current_setting('test.bulk_festival')::uuid,'quiz','','',roster);
 execute 'create function public.synthetic_block_bulk_delete() returns trigger language plpgsql as $fn$begin if old.id='''||greatest(other_id,test_id)::text||'''::uuid then raise exception ''synthetic_delete_failure''; end if; return old; end$fn$';
 execute 'create trigger synthetic_block_bulk before delete on public.festival_registrations for each row execute function public.synthetic_block_bulk_delete()';
 begin
   perform public.delete_festival_participants_bulk(array[test_id,other_id],array[test_id,other_id]);raise exception 'Blocked delete accepted';
 exception when raise_exception then if sqlerrm<>'synthetic_delete_failure' then raise; end if; end;
 if (select count(*) from public.festival_registrations where id in(test_id,other_id))<>2 then raise exception 'Failed batch left partial deletion'; end if;
 execute 'drop trigger synthetic_block_bulk on public.festival_registrations';execute 'drop function public.synthetic_block_bulk_delete()';
 answer:=public.delete_festival_participants_bulk(array[test_id,real_id],array[test_id,real_id]);
 if answer->>'realCount'<>'1' or answer->>'testCount'<>'1' then raise exception 'Superadmin mixed counts incorrect'; end if;
 if exists(select 1 from public.festival_registrations where id in(test_id,real_id)) then raise exception 'Mixed bulk deletion incomplete'; end if;
 if not exists(select 1 from public.festival_registrations where id=other_id) then raise exception 'Unselected entry removed'; end if;
 -- Real multi-selection preserves unselected teammates and published
 -- result snapshots while the existing FK clears a deleted leader link.
 roster:='[{"name":"Real Team Leader","institution":"Synthetic School","grade":"3","category":"Primary","email":"leader@example.invalid","phone":"01999999999","identity":"1111111111111111111111111111111111111111111111111111111111111111","person":"1111111111111111111111111111111111111111111111111111111111111111"},{"name":"Real Member Two","institution":"Synthetic School","grade":"3","category":"Primary","email":"second@example.invalid","phone":"01999999999","identity":"2222222222222222222222222222222222222222222222222222222222222222","person":"2222222222222222222222222222222222222222222222222222222222222222"},{"name":"Real Member Three","institution":"Synthetic School","grade":"3","category":"Primary","email":"third@example.invalid","phone":"01999999999","identity":"3333333333333333333333333333333333333333333333333333333333333333","person":"3333333333333333333333333333333333333333333333333333333333333333"}]';
 team_id:=public.register_festival_roster('synthetic-bulk-delete','team','Synthetic Real Team',gen_random_uuid(),repeat('c',64),roster);
 select id into teammate from public.festival_registrations where group_id=team_id and participant_name='Real Member Two';
 select id into survivor from public.festival_registrations where group_id=team_id and participant_name='Real Member Three';
 update public.festival_registrations set email_verification_state='verified',email_verified_at=now(),participation_accepted_at=now() where group_id=team_id;
 insert into public.festival_results(festival_id,segment_slug,position,recipient,result_type,status,registration_id)
 values(current_setting('test.bulk_festival')::uuid,'team','First','Synthetic Real Team','team','published',team_id) returning id into snapshot_id;
 answer:=public.delete_festival_participants_bulk(array[team_id,teammate],array[team_id,teammate]);
 if answer->>'realCount'<>'2' then raise exception 'Real team bulk count incorrect'; end if;
 if not exists(select 1 from public.festival_registrations where id=survivor and group_id=survivor and not is_test) then raise exception 'Unselected teammate not preserved/promoted'; end if;
 if not exists(select 1 from public.festival_results where id=snapshot_id and registration_id is null and recipient='Synthetic Real Team') then raise exception 'Published result snapshot lost'; end if;
 if (select count(*) from public.audit_logs where action='bulk_delete')<>6 then raise exception 'Bulk audit count incorrect'; end if;
end $$;
rollback;
