begin;

-- Reuse audited single-registration cleanup inside one atomic transaction.
-- Editorial admins may delete TEST teams; real rows still require super_admin.
create function public.delete_festival_participants_bulk(p_ids uuid[],p_expected_ids uuid[])
returns jsonb language plpgsql security definer set search_path='' as $$
declare requested uuid[]; affected uuid[]; expected uuid[]; test_roots uuid[];
  item uuid; role_name text; real_count integer; test_count integer;
begin
  role_name:=coalesce(public.current_admin_role()::text,'');
  if auth.uid() is null or role_name not in ('editor','super_admin') then raise insufficient_privilege; end if;
  if p_ids is null or cardinality(p_ids) not between 1 and 500 or array_position(p_ids,null) is not null
    or p_expected_ids is null or cardinality(p_expected_ids) not between 1 and 1000 or array_position(p_expected_ids,null) is not null then raise exception 'invalid_participant_selection'; end if;
  select array_agg(distinct id order by id) into requested from unnest(p_ids) id;
  select array_agg(distinct id order by id) into expected from unnest(p_expected_ids) id;
  if (select count(*) from public.festival_registrations where id=any(requested))<>cardinality(requested) then raise exception 'participant_selection_changed'; end if;
  if role_name<>'super_admin' and exists(select 1 from public.festival_registrations where id=any(requested) and not is_test) then raise insufficient_privilege; end if;
  select coalesce(array_agg(distinct coalesce(group_id,id) order by coalesce(group_id,id)),'{}'::uuid[]) into test_roots
    from public.festival_registrations where id=any(requested) and is_test;
  -- Lock in a consistent order. Tests expand to whole teams; real entries
  -- retain the existing selected-row semantics and leader promotion behavior.
  perform 1 from public.festival_registrations
    where id=any(requested) or id=any(test_roots) or group_id=any(test_roots) order by id for update;
  select array_agg(id order by id),count(*) filter(where not is_test),count(*) filter(where is_test)
    into affected,real_count,test_count from public.festival_registrations
    where id=any(requested) or id=any(test_roots) or group_id=any(test_roots);
  if affected is distinct from expected then raise exception 'participant_selection_changed'; end if;
  if role_name<>'super_admin' and real_count>0 then raise insufficient_privilege; end if;
  -- Verify every selected row survived locking before making any changes.
  if not requested<@affected then raise exception 'participant_selection_changed'; end if;
  foreach item in array test_roots loop
    if not public.delete_admin_test_registration(item) then raise exception 'participant_selection_changed'; end if;
  end loop;
  for item in select id from public.festival_registrations where id=any(requested) and not is_test order by id loop
    if not public.delete_festival_participant(item) then raise exception 'participant_selection_changed'; end if;
  end loop;
  insert into public.audit_logs(actor_id,actor_email,action,entity_type,entity_id,before_data)
    values(auth.uid(),(select email from auth.users where id=auth.uid()),'bulk_delete','festival_registrations',null,
      jsonb_build_object('requested_ids',requested,'deleted_ids',affected,'real_count',real_count,'test_count',test_count));
  return jsonb_build_object('deletedIds',to_jsonb(affected),'realCount',real_count,'testCount',test_count);
end $$;
revoke all on function public.delete_festival_participants_bulk(uuid[],uuid[]) from public,anon,authenticated,service_role;
grant execute on function public.delete_festival_participants_bulk(uuid[],uuid[]) to authenticated;

commit;
