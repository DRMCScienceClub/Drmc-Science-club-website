begin;

-- Deletion is a narrow, audited RPC. No client role receives table DELETE.
create function public.delete_festival_participant(p_id uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare
  target public.festival_registrations%rowtype;
  replacement uuid;
begin
  if public.current_admin_role() is distinct from 'super_admin'::public.app_role then
    raise insufficient_privilege;
  end if;

  select * into target from public.festival_registrations where id=p_id for update;
  if not found then return false; end if;

  -- A team's leader references their own row. Promote the first remaining
  -- member before deleting that row so the self-referencing FK stays valid.
  if target.group_id=p_id then
    perform 1 from public.festival_registrations where group_id=p_id and id<>p_id for update;
    select id into replacement from public.festival_registrations
      where group_id=p_id and id<>p_id order by created_at,id limit 1;
    if replacement is not null then
      update public.festival_registrations set group_id=replacement where id=replacement;
      update public.festival_registrations set group_id=replacement where group_id=p_id and id<>p_id;
    end if;
  end if;

  insert into public.audit_logs(actor_id,actor_email,action,entity_type,entity_id,before_data)
  values(auth.uid(),(select email from auth.users where id=auth.uid()),
    'delete','festival_registrations',p_id::text,
    jsonb_build_object('registration_number',target.registration_number,
      'festival_id',target.festival_id,'segment_slug',target.segment_slug,
      'team_name',target.team_name));
  delete from public.festival_registrations where id=p_id;
  return true;
end $$;

revoke all on function public.delete_festival_participant(uuid) from public,anon,authenticated,service_role;
grant execute on function public.delete_festival_participant(uuid) to authenticated;
commit;
