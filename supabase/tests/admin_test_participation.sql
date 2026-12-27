-- Run ONLY in a disposable local/staging database after all migrations.
-- Synthetic fixtures, no mail provider calls. Every row is rolled back.
begin;
do $$
declare u uuid; role_name text; festival uuid;
begin
 foreach role_name in array array['editor','executive_admin','super_admin','contributor'] loop
   u:=gen_random_uuid();
   insert into auth.users(id,email) values(u,'synthetic-'||role_name||'@example.invalid');
   update public.profiles set role=role_name::public.app_role,is_active=true where id=u;
   perform set_config('test.'||role_name,u::text,true);
 end loop;
 insert into public.festivals(title,slug,status,published_at,registration_status,data)
 values('Synthetic test participation','synthetic-admin-test-participation','published',now(),'open',
 '{"status":"upcoming","segments":[{"slug":"quiz","title":"Quiz","registrationMode":"individual","eligibleClasses":["3","4","5"],"categoryRules":[{"name":"Primary","classes":["3","4","5"]}]},{"slug":"team","title":"Team","registrationMode":"team","minMembers":2,"maxMembers":3,"allowMixedClasses":true,"eligibleClasses":["3","4","5"],"categoryRules":[{"name":"Primary","classes":["3","4","5"]}]}]}') returning id into festival;
 perform set_config('test.festival',festival::text,true);
end $$;
set local role authenticated;
do $$
declare role_name text; receipt uuid; retry uuid; team_id uuid; req uuid; number text;
 roster jsonb:='[{"name":"Synthetic Student","institution":"Synthetic School","grade":"3","category":"Primary","email":"admin@gmail.com","phone":"01999999999"}]';
 bad jsonb;
begin
 foreach role_name in array array['editor','executive_admin','super_admin'] loop
   perform set_config('request.jwt.claim.sub',current_setting('test.'||role_name),true);
   req:=gen_random_uuid();
   receipt:=public.create_admin_test_registration(req,current_setting('test.festival')::uuid,'quiz','','',roster);
   retry:=public.create_admin_test_registration(req,current_setting('test.festival')::uuid,'quiz','','',roster);
   if receipt is distinct from retry then raise exception 'Retry created duplicate'; end if;
   if not exists(select 1 from public.festival_registrations where id=receipt and is_test and test_created_by=auth.uid()
     and email_verification_state='verified' and contact_phone='+8801999999999') then raise exception 'Test creation/normalization failed'; end if;
   if exists(select 1 from public.find_result_registrations_page(current_setting('test.festival')::uuid,'quiz','Synthetic',0,30) where id=receipt) then raise exception 'Test leaked into result picker'; end if;
   perform set_config('test.last_id',receipt::text,true);
   select registration_number into number from public.festival_registrations where id=receipt;
   perform set_config('test.last_number',number,true);
   retry:=public.create_admin_test_registration(gen_random_uuid(),current_setting('test.festival')::uuid,'quiz','','',roster);
   if not public.delete_admin_test_registration(retry) then raise exception 'Role cannot remove TEST'; end if;
   if role_name<>'super_admin' and not public.delete_admin_test_registration(receipt) then raise exception 'Role cannot remove TEST'; end if;
 end loop;
 perform set_config('request.jwt.claim.sub',current_setting('test.editor'),true);
 team_id:=public.create_admin_test_registration(gen_random_uuid(),current_setting('test.festival')::uuid,'team','Synthetic Team','',
   roster||jsonb_build_array((roster->0)||'{"name":"Second Student","institution":"Another School"}'::jsonb));
 if (select count(*) from public.festival_registrations where id=team_id or group_id=team_id)<>2 then raise exception 'Team missing members'; end if;
 if not public.delete_admin_test_registration(team_id) then raise exception 'Team cleanup failed'; end if;
 if exists(select 1 from public.festival_registrations where id=team_id or group_id=team_id) then raise exception 'Team members remain'; end if;
 begin
   perform public.create_admin_test_registration(gen_random_uuid(),current_setting('test.festival')::uuid,'quiz','','',jsonb_set(roster,'{0,grade}','"1"'));
   raise exception 'Class 1 accepted';
 exception when raise_exception then if sqlerrm<>'invalid_eligibility' then raise; end if; end;
 begin
   perform public.create_admin_test_registration(gen_random_uuid(),current_setting('test.festival')::uuid,'team','Synthetic Team','',roster||roster);
   raise exception 'Duplicate team accepted';
 exception when raise_exception then if sqlerrm<>'duplicate_member' then raise; end if; end;
 perform set_config('request.jwt.claim.sub',current_setting('test.contributor'),true);
 begin
   perform public.create_admin_test_registration(gen_random_uuid(),current_setting('test.festival')::uuid,'quiz','','',roster);
   raise exception 'Contributor created TEST';
 exception when insufficient_privilege then null; end;
 begin
   perform public.delete_admin_test_registration(current_setting('test.last_id')::uuid);
   raise exception 'Contributor removed TEST';
 exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claim.sub','',true);
 begin
   perform public.create_admin_test_registration(gen_random_uuid(),current_setting('test.festival')::uuid,'quiz','','',roster);
   raise exception 'Missing identity created TEST';
 exception when insufficient_privilege then null; end;
 begin
   perform public.delete_admin_test_registration(current_setting('test.last_id')::uuid);
   raise exception 'Missing identity removed TEST';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$
declare lookup jsonb; real_id uuid; pending jsonb; roster jsonb; test_id uuid:=current_setting('test.last_id')::uuid;
begin
 if has_function_privilege('anon','public.create_admin_test_registration(uuid,uuid,text,text,text,jsonb)','EXECUTE')
   or has_function_privilege('anon','public.delete_admin_test_registration(uuid)','EXECUTE') then raise exception 'Anonymous test RPC grant'; end if;
 if has_column_privilege('authenticated','public.festival_registrations','is_test','INSERT')
   or has_column_privilege('authenticated','public.festival_registrations','is_test','UPDATE')
   or has_table_privilege('anon','public.real_festival_registrations','SELECT') then raise exception 'Test marker/view permissions weakened'; end if;
 lookup:=public.lookup_festival_card_by_number(current_setting('test.last_number'),repeat('a',64),repeat('b',64));
 if lookup->>'state'<>'not_found' then raise exception 'TEST public card leak'; end if;
 lookup:=public.lookup_festival_cards_by_contact('email','admin@gmail.com',repeat('c',64),repeat('d',64),0);
 if jsonb_array_length(lookup->'rows')<>0 then raise exception 'TEST email lookup leak'; end if;
 lookup:=public.lookup_festival_cards_by_contact('phone','+8801999999999',repeat('c',64),repeat('e',64),0);
 if jsonb_array_length(lookup->'rows')<>0 then raise exception 'TEST phone lookup leak'; end if;
 begin
   insert into public.festival_results(festival_id,segment_slug,recipient,status,registration_id)
   values(current_setting('test.festival')::uuid,'quiz','Synthetic Student','published',test_id);
   raise exception 'Published TEST result accepted';
 exception when raise_exception then if sqlerrm not in ('Test registrations cannot be added to results','Registration is unavailable for this result') then raise; end if; end;
 begin
   insert into public.festival_results(festival_id,segment_slug,recipient,status,member_ids)
   values(current_setting('test.festival')::uuid,'quiz','Synthetic Student','draft',array[test_id]);
   raise exception 'Forged TEST member accepted';
 exception when raise_exception then if sqlerrm<>'Test registrations cannot be added to results' then raise; end if; end;
 roster:='[{"name":"Real Synthetic Student","institution":"Synthetic School","grade":"3","category":"Primary","email":"admin@gmail.com","phone":"01999999999","identity":"ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff","person":"eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee"}]';
 pending:=public.create_pending_festival_registration(gen_random_uuid(),repeat('a',64),'synthetic-admin-test-participation','quiz','',roster,repeat('f',64),jsonb_build_array(repeat('e',64)));
 if not exists(select 1 from public.pending_festival_registrations where id=(pending->>'id')::uuid and finalized_id is null) then raise exception 'Dummy contacts bypassed pending verification'; end if;
 -- Exercise the existing real finalizer without sending email. TEST contact
 -- records must not block this real duplicate claim. New real rows stay pending.
 real_id:=public.register_festival_roster('synthetic-admin-test-participation','quiz','',gen_random_uuid(),repeat('b',64),roster);
 if not exists(select 1 from public.festival_registrations where id=real_id and not is_test and email_verification_state='pending') then raise exception 'Real flow bypassed verification'; end if;
 perform set_config('request.jwt.claim.sub',current_setting('test.editor'),true);
 begin
   perform public.delete_admin_test_registration(real_id);
   raise exception 'Real registration removed through TEST RPC';
 exception when insufficient_privilege then null; end;
 if not public.delete_admin_test_registration(test_id) or not exists(select 1 from public.festival_registrations where id=real_id) then raise exception 'Cleanup affected real registration'; end if;
 if not exists(select 1 from public.audit_logs where action='create_test' and entity_id=test_id::text)
   or not exists(select 1 from public.audit_logs where action='delete_test' and entity_id=test_id::text) then raise exception 'Missing TEST audit'; end if;
 if exists(select 1 from public.festival_confirmation_challenges where registration_id=test_id) then raise exception 'Unexpected test email challenge'; end if;
end $$;
rollback;
