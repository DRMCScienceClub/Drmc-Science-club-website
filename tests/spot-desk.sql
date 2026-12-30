-- Run only on a disposable migrated database. No persistent test rows.
begin;
do $$
declare
  actor uuid:=gen_random_uuid(); fest uuid:=gen_random_uuid(); req uuid:=gen_random_uuid();
  ca_id uuid:=gen_random_uuid(); ca_token uuid; result jsonb; receipt uuid; saved jsonb;
  seg jsonb:='{"title":"Demo","slug":"demo","registrationMode":"closed","spotMode":"team","minMembers":2,"maxMembers":2,
    "spotEnabled":true,"spotFee":300,"eligibleClasses":["3","4","5"],"categoryRules":[{"name":"Primary","classes":["3","4","5"]}]}';
  roster jsonb;
begin
  assert not has_function_privilege('anon','public.festival_desk(text,uuid,uuid,text,text,text)','EXECUTE');
  assert not has_function_privilege('anon','public.register_spot_roster(uuid,uuid,text,uuid,text,jsonb,jsonb,boolean)','EXECUTE');
  assert not has_function_privilege('authenticated','public.register_spot_roster(uuid,uuid,text,uuid,text,jsonb,jsonb,boolean)','EXECUTE');
  assert not has_column_privilege('authenticated','public.festival_registrations','spot_card','SELECT');
  assert not has_column_privilege('authenticated','public.festival_registrations','desk_token','SELECT');
  insert into auth.users(id,email) values(actor,'desk-test@example.invalid');
  insert into public.festivals(id,slug,title,status,published_at,data,registration_status)
    values(fest,'desk-test','Test Festival','published',now(),jsonb_build_object('segments',jsonb_build_array(seg)),'closed');
  insert into public.campus_ambassador_applications(id,festival_id,reference_code,applicant_name,email,phone,institution,
    facebook_url,previous_ambassador,willing_to_promote,motivation,photo_path)
    values(ca_id,fest,'CA-98989898','Test CA','ca@example.invalid','01999999999','College','test',false,true,'test','test')
    returning desk_token into ca_token;
  perform set_config('app.uid',actor::text,true);
  perform set_config('request.jwt.claim.sub',actor::text,true);
  begin
    perform public.festival_desk('campus-ambassador',fest,ca_token,null,'confirm',null);
    raise exception 'inactive admin accepted';
  exception when insufficient_privilege then null;
  end;
  update public.profiles set role='editor',is_active=true where id=actor;
  assert public.festival_desk('campus-ambassador',fest,ca_token,null,'confirm',null) is null;
  update public.campus_ambassador_applications set email_verified_at=now() where id=ca_id;
  assert public.festival_desk('campus-ambassador',fest,ca_token,null,'lookup',null)->>'status'='accepted';
  assert public.festival_desk('campus-ambassador',fest,ca_token,null,'confirm',null)->>'status'='verified';
  assert public.festival_desk('campus-ambassador',fest,null,'CA-98989898','confirm',null)->>'status'='verified';
  assert (select count(*) from public.audit_logs where action='ca_desk_verified' and entity_id=ca_id::text)=1;
  assert public.festival_desk('spot-registration',fest,ca_token,null,'lookup',null) is null;
  select jsonb_agg(jsonb_build_object('identity',repeat(i::text,64),'person',repeat(i::text,64),'name','Test '||i,
    'email',i||'@example.invalid','phone','+8801999999999','grade','4','category','Primary','institution','College',
    'selectedOlympiads','[]'::jsonb,'caApplicationId',case when i=1 then ca_id end) order by i)
    into roster from generate_series(1,2) i;
  assert to_regprocedure('public.submit_spot_registration(uuid,text,uuid,text,jsonb,jsonb,text)') is null;
  assert to_regprocedure('public.spot_registration_card(uuid,text)') is null;
  begin
    perform public.register_spot_roster(gen_random_uuid(),fest,'demo',req,'Test team',roster,seg,true);
    raise exception 'unknown actor accepted';
  exception when insufficient_privilege then null;
  end;
  update public.profiles set is_active=false where id=actor;
  begin
    perform public.register_spot_roster(actor,fest,'demo',req,'Test team',roster,seg,true);
    raise exception 'inactive volunteer accepted';
  exception when insufficient_privilege then null;
  end;
  update public.profiles set is_active=true where id=actor;
  begin
    perform public.register_spot_roster(actor,fest,'demo',req,'Test team',roster,seg,false);
    raise exception 'accepted without payment confirmation';
  exception when raise_exception then if sqlerrm<>'payment_acknowledgment_required' then raise; end if;
  end;
  saved:=public.register_spot_roster(actor,fest,'demo',req,'Test team',roster,seg,true);
  assert saved->>'payment'='paid' and jsonb_array_length(saved->'members')=2;
  assert saved->'members'->0->>'number' ~ '^PC04T[0-9]{8}$';
  assert saved->'members'->0->>'number'<>saved->'members'->1->>'number';
  assert saved=public.register_spot_roster(actor,fest,'demo',req,'Test team',roster,seg,true);
  assert public.register_spot_roster(actor,fest,'demo',gen_random_uuid(),'Test team',roster,seg,true)->>'error'='duplicate_member';
  select id into receipt from public.festival_registrations where request_id=req;
  assert (select count(*) from public.audit_logs where action='spot_registered' and entity_id=receipt::text and actor_id=actor)=1;
  assert (select count(*) from public.festival_registrations where festival_id=fest and status='registered'
    and desk_token is null and spot_card is null and recorded_by=actor and desk_confirmed_by=actor
    and source='on_spot' and participation_accepted_at is not null and email_verified_at is null)=2;
  assert exists(select from public.find_result_registrations_page(fest,'demo','Test',0,30));
  assert (select ca_application_id=ca_id from public.festival_registrations where id=receipt);
  assert public.review_festival_registration(receipt,
    (select revision from public.festival_registrations where id=receipt),'present','');
  assert (select attendance='present' from public.festival_registrations where id=receipt);
  assert saved=public.register_spot_roster(actor,fest,'demo',req,'Test team',roster,seg,true);
  assert (select attendance='present' from public.festival_registrations where id=receipt);
  assert public.festival_desk('spot-registration',fest,null,saved->'members'->0->>'number','confirm','cash') is null;
  assert public.lookup_festival_card_by_number(saved->'members'->0->>'number',repeat('a',64),repeat('b',64))->>'state'='not_found';
  seg:=seg||'{"slug":"free","spotFee":0,"registrationMode":"individual","spotEnabled":false}'::jsonb;
  update public.festivals set data=jsonb_build_object('segments',jsonb_build_array(data->'segments'->0,seg)) where id=fest;
  begin
    perform public.register_spot_roster(actor,fest,'free',gen_random_uuid(),'',roster-1,seg,false);
    raise exception 'disabled accepted';
  exception when raise_exception then if sqlerrm<>'registration_unavailable' then raise; end if;
  end;
  seg:=seg||'{"spotEnabled":true}'::jsonb;
  update public.festivals set data=jsonb_build_object('segments',jsonb_build_array(data->'segments'->0,seg)) where id=fest;
  result:=public.register_spot_roster(actor,fest,'free',gen_random_uuid(),'',roster-1,seg,false);
  assert result->>'payment'='free' and result->'members'->0->>'number' ~ '^PC04S[0-9]{8}$';
  result:=public.spot_desk_overview(fest,null,null,'registered',100);
  assert result->>'registered'='2' and result->>'spot_pending'='0' and jsonb_array_length(result->'entries')=2;
  assert not (result->'entries'->0 ?| array['spot_card','desk_token','contact_email','contact_phone']);

  -- The same segment online must still require a valid challenge before issuing an ID.
  update public.festivals set registration_status='open' where id=fest;
  req:=gen_random_uuid();
  perform public.create_pending_festival_registration(req,repeat('a',64),'desk-test','free','',
    jsonb_set(roster-0,'{0,identity}',to_jsonb(repeat('f',64))),repeat('b',64),jsonb_build_array(repeat('c',64)));
  result:=public.issue_pending_festival_code(repeat('c',64),repeat('d',64),repeat('b',64));
  assert result->>'state'='ready';
  assert public.mark_pending_festival_delivery((result->>'challengeId')::uuid,true);
  assert public.verify_pending_festival_code(repeat('c',64),repeat('f',64),repeat('e',64))='invalid';
  assert not exists(select from public.festival_registrations where request_id=req);
  assert public.verify_pending_festival_code(repeat('c',64),repeat('d',64),repeat('e',64))='confirmed';
  assert (select email_verification_state='verified' and desk_token is null and spot_card is null
    and public.lookup_festival_card_by_number(registration_number,repeat('a',64),repeat('b',64))->>'state'='found'
    from public.festival_registrations where request_id=req);

  for i in 1..60 loop perform public.desk_limit('volunteer:'||actor::text,60); end loop;
  assert public.register_spot_roster(actor,fest,'free',gen_random_uuid(),'',roster-0,seg,false)->>'error'='rate_limit';
end $$;
set constraints all immediate;
rollback;
