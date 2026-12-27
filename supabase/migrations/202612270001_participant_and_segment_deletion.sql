begin;

-- A finalized registration can have a pending verification record linked to
-- it. Remove that private workflow row only when its registration is explicitly
-- deleted; its member and code rows cascade from the pending row.
create or replace function public.delete_festival_participant(p_id uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare
  target public.festival_registrations%rowtype;
  replacement uuid;
  linked_pending_count integer := 0;
begin
  if public.current_admin_role() is distinct from 'super_admin'::public.app_role then
    raise insufficient_privilege;
  end if;

  select * into target from public.festival_registrations where id=p_id for update;
  if not found then return false; end if;

  -- Keep the audit record while clearing the FK that otherwise blocks deletion.
  delete from public.pending_festival_registrations where finalized_id=p_id;
  get diagnostics linked_pending_count = row_count;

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
      'team_name',target.team_name,'linked_pending_verification_records',linked_pending_count));
  delete from public.festival_registrations where id=p_id;
  return true;
end $$;

revoke all on function public.delete_festival_participant(uuid) from public,anon,authenticated,service_role;
grant execute on function public.delete_festival_participant(uuid) to authenticated;

-- Segment deletion is also a single transaction. Editors may remove a segment
-- while retaining registration history. Deleting registrations requires the
-- existing exact super_admin role and delegates each deletion to the audited
-- participant RPC above.
create or replace function public.remove_festival_segments(
  p_festival_id uuid,
  p_segment_ids uuid[],
  p_delete_registrations boolean default false,
  p_segment_slugs text[] default '{}'::text[]
)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  segment_count integer;
  registrations_deleted integer := 0;
  registration record;
begin
  if coalesce(public.current_admin_role()::text,'') not in ('editor','super_admin') then
    raise insufficient_privilege;
  end if;
  if coalesce(cardinality(p_segment_ids),0)=0 and coalesce(cardinality(p_segment_slugs),0)=0 then
    return jsonb_build_object('segments_removed',0,'registrations_deleted',0);
  end if;
  if p_delete_registrations and public.current_admin_role() is distinct from 'super_admin'::public.app_role then
    raise insufficient_privilege;
  end if;

  perform 1 from public.festivals where id=p_festival_id for update;
  if not found then raise exception 'festival_not_found'; end if;
  perform 1 from public.festival_segments
    where festival_id=p_festival_id and id=any(coalesce(p_segment_ids,'{}'::uuid[])) for update;
  select count(*) into segment_count from public.festival_segments
    where festival_id=p_festival_id and id=any(coalesce(p_segment_ids,'{}'::uuid[]));
  if segment_count<>coalesce(cardinality(p_segment_ids),0) then raise exception 'segment_selection_changed'; end if;

  if p_delete_registrations then
    for registration in
      select r.id from public.festival_registrations r
      where r.festival_id=p_festival_id and (
        r.segment_slug=any(coalesce(p_segment_slugs,'{}'::text[]))
        or exists (
          select 1 from public.festival_segments s
          where s.festival_id=r.festival_id and s.slug=r.segment_slug
            and s.id=any(coalesce(p_segment_ids,'{}'::uuid[]))
        )
      )
      order by r.created_at,r.id
    loop
      if public.delete_festival_participant(registration.id) then
        registrations_deleted := registrations_deleted+1;
      end if;
    end loop;
  end if;

  delete from public.festival_segments where festival_id=p_festival_id and id=any(coalesce(p_segment_ids,'{}'::uuid[]));
  return jsonb_build_object('segments_removed',segment_count,'registrations_deleted',registrations_deleted);
end $$;

revoke all on function public.remove_festival_segments(uuid,uuid[],boolean,text[]) from public,anon,authenticated,service_role;
grant execute on function public.remove_festival_segments(uuid,uuid[],boolean,text[]) to authenticated;

commit;
