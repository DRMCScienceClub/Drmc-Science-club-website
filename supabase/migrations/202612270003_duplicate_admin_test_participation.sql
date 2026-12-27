begin;

-- Duplicate ONLY an explicitly marked test roster. Every copy passes through
-- the existing test creator, preserving saved segment rules, audit and no-mail
-- behavior. All copies commit together, or the entire batch rolls back.
create function public.duplicate_admin_test_registration(p_id uuid,p_copies integer,p_request uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare target public.festival_registrations%rowtype; leader public.festival_registrations%rowtype;
  roster jsonb; members jsonb; member_count integer; i integer; copy_id uuid; request_id uuid;
  ids uuid[]:='{}'; team text; previous public.audit_logs%rowtype; answer jsonb;
begin
  if auth.uid() is null or coalesce(public.current_admin_role()::text,'') not in ('editor','super_admin') then raise insufficient_privilege; end if;
  if p_copies is null or p_copies not between 1 and 100 or p_request is null then raise exception 'invalid_test_copy_count'; end if;
  select * into target from public.festival_registrations where id=p_id;
  if not found then raise exception 'test_template_unavailable'; end if;
  if not target.is_test then raise exception 'not_test_registration'; end if;
  perform pg_advisory_xact_lock(hashtextextended('test-copy:'||p_request::text,0));
  select * into previous from public.audit_logs where action='duplicate_test' and entity_type='festival_registrations' and entity_id=p_request::text limit 1;
  if found then
    if previous.actor_id is distinct from auth.uid() or previous.after_data->>'source_id'<>p_id::text
      or (previous.after_data->>'copies')::int<>p_copies then raise exception 'retry_changed'; end if;
    return previous.after_data-'source_id';
  end if;
  select * into leader from public.festival_registrations where id=coalesce(target.group_id,target.id) for share;
  if not found or not leader.is_test then raise exception 'test_template_unavailable'; end if;
  perform 1 from public.festival_registrations where id=leader.id or group_id=leader.id order by id for share;
  if exists(select 1 from public.festival_registrations where (id=leader.id or group_id=leader.id) and not is_test) then raise exception 'mixed_test_team'; end if;
  select jsonb_agg(jsonb_build_object('name',participant_name,'institution',institution,'grade',grade,
    'category',category,'email',contact_email,'phone',contact_phone) order by (id=leader.id) desc,registration_number),count(*)
    into roster,member_count from public.festival_registrations where is_test and (id=leader.id or group_id=leader.id);
  if member_count*p_copies>1000 then raise exception 'test_batch_too_large'; end if;
  for i in 1..p_copies loop
    -- Deterministic per-copy request IDs make a retried batch idempotent.
    -- Existing creator also binds each request to the actor and payload hash.
    request_id:=md5('admin-test-copy:'||p_request::text||':'||i::text)::uuid;
    select jsonb_agg(value||jsonb_build_object('name',left(value->>'name',103)||' [TEST '||i::text||'-'||ord::text||']') order by ord)
      into members from jsonb_array_elements(roster) with ordinality m(value,ord);
    team:=case when nullif(leader.team_name,'') is null then '' else left(leader.team_name,84)||' [TEST '||i::text||']' end;
    copy_id:=public.create_admin_test_registration(request_id,leader.festival_id,leader.segment_slug,team,coalesce(leader.project_type,''),members);
    ids:=array_append(ids,copy_id);
  end loop;
  answer:=jsonb_build_object('copies',p_copies,'participants',member_count*p_copies,'ids',to_jsonb(ids));
  insert into public.audit_logs(actor_id,actor_email,action,entity_type,entity_id,after_data)
    values(auth.uid(),(select email from auth.users where id=auth.uid()),'duplicate_test','festival_registrations',p_request::text,answer||jsonb_build_object('source_id',p_id));
  return answer;
end $$;
revoke all on function public.duplicate_admin_test_registration(uuid,integer,uuid) from public,anon,authenticated,service_role;
grant execute on function public.duplicate_admin_test_registration(uuid,integer,uuid) to authenticated;

commit;
