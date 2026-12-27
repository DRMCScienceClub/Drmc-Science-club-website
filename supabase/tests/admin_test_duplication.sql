-- Disposable database only; run after all migrations. All fixtures roll back.
begin;
do $$
declare account uuid; role_name text; festival uuid;
begin
 foreach role_name in array array['editor','executive_admin','super_admin','contributor'] loop
   account:=gen_random_uuid();
   insert into auth.users(id,email) values(account,'duplicate-test-'||role_name||'@example.invalid');
   update public.profiles set role=role_name::public.app_role,is_active=true where id=account;
   perform set_config('test.duplicate_'||role_name,account::text,true);
 end loop;
 insert into public.festivals(title,slug,status,published_at,registration_status,data)
 values('Synthetic duplication festival','synthetic-duplication-festival','published',now(),'open',
 '{"status":"upcoming","segments":[{"slug":"quiz","title":"Quiz","registrationMode":"individual","eligibleClasses":["3","4","5"],"categoryRules":[{"name":"Primary","classes":["3","4","5"]}]},{"slug":"team","title":"Team","registrationMode":"team","minMembers":2,"maxMembers":3,"allowMixedClasses":true,"eligibleClasses":["3","4","5"],"categoryRules":[{"name":"Primary","classes":["3","4","5"]}]}]}') returning id into festival;
 perform set_config('test.duplicate_festival',festival::text,true);
end $$;
set local role authenticated;
do $$
declare role_name text; source uuid; team_source uuid; member_source uuid; request uuid; answer jsonb; retry jsonb; amount integer;
 roster jsonb:='[{"name":"Synthetic Student","institution":"Synthetic School","grade":"3","category":"Primary","email":"admin@gmail.com","phone":"01999999999"}]';
 leader uuid; created uuid;
begin
 foreach role_name in array array['editor','executive_admin','super_admin'] loop
   perform set_config('request.jwt.claim.sub',current_setting('test.duplicate_'||role_name),true);
   source:=public.create_admin_test_registration(gen_random_uuid(),current_setting('test.duplicate_festival')::uuid,'quiz','','',roster);
   request:=gen_random_uuid();
   answer:=public.duplicate_admin_test_registration(source,20,request);
   if answer->>'copies'<>'20' or answer->>'participants'<>'20' or jsonb_array_length(answer->'ids')<>20 then raise exception 'Incorrect batch size'; end if;
   select count(*) into amount from public.festival_registrations where id in(select value::uuid from jsonb_array_elements_text(answer->'ids')) and is_test and test_created_by=auth.uid();
   if amount<>20 then raise exception 'Missing copies or wrong marker/creator'; end if;
   retry:=public.duplicate_admin_test_registration(source,20,request);
   if retry<>answer then raise exception 'Retry changed batch'; end if;
   begin
     perform public.duplicate_admin_test_registration(source,21,request);
     raise exception 'Changed count accepted under existing batch request';
   exception when raise_exception then if sqlerrm<>'retry_changed' then raise; end if; end;
   perform set_config('test.duplicate_source',source::text,true);
 end loop;
 perform set_config('request.jwt.claim.sub',current_setting('test.duplicate_editor'),true);
 source:=current_setting('test.duplicate_source')::uuid;
 foreach amount in array array[1,50,100] loop
   answer:=public.duplicate_admin_test_registration(source,amount,gen_random_uuid());
   if jsonb_array_length(answer->'ids')<>amount then raise exception 'Preset/custom count incorrect'; end if;
   if (select count(*) from public.festival_registrations where id in(select value::uuid from jsonb_array_elements_text(answer->'ids')) and is_test)<>amount then raise exception 'Preset copies not saved'; end if;
 end loop;
 foreach amount in array array[0,-1,101] loop
   begin
     perform public.duplicate_admin_test_registration(source,amount,gen_random_uuid());
     raise exception 'Invalid count accepted';
   exception when raise_exception then if sqlerrm<>'invalid_test_copy_count' then raise; end if; end;
 end loop;
 team_source:=public.create_admin_test_registration(gen_random_uuid(),current_setting('test.duplicate_festival')::uuid,'team','Synthetic Team','',roster||jsonb_build_array((roster->0)||'{"name":"Second Student","institution":"Another School"}'::jsonb));
 select id into member_source from public.festival_registrations where group_id=team_source and id<>team_source;
 answer:=public.duplicate_admin_test_registration(member_source,20,gen_random_uuid());
 if answer->>'participants'<>'40' then raise exception 'Team copy omitted members'; end if;
 for leader in select value::uuid from jsonb_array_elements_text(answer->'ids') loop
   if (select count(*) from public.festival_registrations where id=leader or group_id=leader)<>2 then raise exception 'Broken copied team'; end if;
   if not public.delete_admin_test_registration(leader) then raise exception 'Could not remove copied team'; end if;
 end loop;
 if not exists(select 1 from public.festival_registrations where id=team_source) then raise exception 'Cleanup removed original'; end if;
 -- Current rules are revalidated: changing a segment to incomplete must reject
 -- the entire batch, without leaving partial copies.
 perform set_config('test.team_template',team_source::text,true);
 perform set_config('request.jwt.claim.sub',current_setting('test.duplicate_contributor'),true);
 begin
   perform public.duplicate_admin_test_registration(source,20,gen_random_uuid());
   raise exception 'Contributor could duplicate tests';
 exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claim.sub','',true);
 begin
   perform public.duplicate_admin_test_registration(source,20,gen_random_uuid());
   raise exception 'Missing identity could duplicate tests';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$
declare real_id uuid; before_count integer; after_count integer; roster jsonb; batch uuid; collision uuid;
begin
 if has_function_privilege('anon','public.duplicate_admin_test_registration(uuid,integer,uuid)','EXECUTE') then raise exception 'Anonymous duplication grant'; end if;
 roster:='[{"name":"Real Synthetic Student","institution":"Synthetic School","grade":"3","category":"Primary","email":"admin@gmail.com","phone":"01999999999","identity":"ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff","person":"eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee"}]';
 real_id:=public.register_festival_roster('synthetic-duplication-festival','quiz','',gen_random_uuid(),repeat('b',64),roster);
 perform set_config('request.jwt.claim.sub',current_setting('test.duplicate_editor'),true);
 begin
   perform public.duplicate_admin_test_registration(real_id,20,gen_random_uuid());
   raise exception 'Real registration duplicated';
 exception when raise_exception then if sqlerrm<>'not_test_registration' then raise; end if; end;
 -- Force a conflict on copy 2 after copy 1 has inserted, then ensure the
 -- entire batch rolled back rather than leaving a partially created set.
 batch:=gen_random_uuid();
 collision:=public.create_admin_test_registration(md5('admin-test-copy:'||batch::text||':2')::uuid,current_setting('test.duplicate_festival')::uuid,'quiz','','',roster);
 select count(*) into before_count from public.festival_registrations;
 begin
   perform public.duplicate_admin_test_registration(current_setting('test.duplicate_source')::uuid,20,batch);
   raise exception 'Conflicting retry unexpectedly accepted';
 exception when raise_exception then if sqlerrm<>'retry_changed' then raise; end if; end;
 select count(*) into after_count from public.festival_registrations;
 if before_count<>after_count then raise exception 'Partial batch committed before retry conflict'; end if;
 select count(*) into before_count from public.festival_registrations;
 update public.festivals set data=jsonb_set(data,'{segments,1,minMembers}','3') where id=current_setting('test.duplicate_festival')::uuid;
 begin
   perform public.duplicate_admin_test_registration(current_setting('test.team_template')::uuid,20,gen_random_uuid());
   raise exception 'Invalid team copied';
 exception when raise_exception then if sqlerrm<>'invalid_roster' then raise; end if; end;
 select count(*) into after_count from public.festival_registrations;
 if before_count<>after_count then raise exception 'Failed batch left partial copies'; end if;
 if exists(select 1 from public.festival_registrations where festival_id=current_setting('test.duplicate_festival')::uuid and is_test and email_verification_state<>'verified') then raise exception 'Copied tests await email'; end if;
 if exists(select 1 from public.festival_confirmation_challenges c join public.festival_registrations r on r.id=c.registration_id where r.festival_id=current_setting('test.duplicate_festival')::uuid and r.is_test) then raise exception 'Copied test created email challenge'; end if;
 if (select count(*) from public.audit_logs where action='duplicate_test')<4 then raise exception 'Batch audit missing'; end if;
end $$;
rollback;
