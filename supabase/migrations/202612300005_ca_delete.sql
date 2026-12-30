begin;

-- Only a superadmin may remove an application. Participant registrations are
-- preserved by the existing ON DELETE SET NULL referral foreign key.
create function public.delete_campus_ambassador_application(p_id uuid,p_reference text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare application public.campus_ambassador_applications%rowtype;
  referral_count integer; award_count integer;
begin
  if public.current_admin_role() is distinct from 'super_admin' then raise insufficient_privilege; end if;
  select * into application from public.campus_ambassador_applications where id=p_id for update;
  if not found then return jsonb_build_object('state','not_found'); end if;
  if application.reference_code is distinct from p_reference then
    return jsonb_build_object('state','changed');
  end if;
  select count(*) into referral_count from public.festival_registrations where ca_application_id=p_id;
  select count(*) into award_count from public.campus_ambassador_awards where application_id=p_id;

  delete from public.campus_ambassador_awards where application_id=p_id;
  delete from public.campus_ambassador_applications where id=p_id;
  insert into public.audit_logs(actor_id,actor_email,action,entity_type,entity_id,before_data)
    values(auth.uid(),(select email from auth.users where id=auth.uid()),'delete_campus_ambassador_application',
      'campus_ambassador_applications',p_id::text,
      jsonb_build_object('festival_id',application.festival_id,'reference',application.reference_code,
        'status',application.status,'photo_path',application.photo_path,
        'referral_count',referral_count,'award_count',award_count));
  return jsonb_build_object('state','deleted','photo_path',application.photo_path,
    'referral_count',referral_count,'award_count',award_count);
end $$;

revoke all on function public.delete_campus_ambassador_application(uuid,text)
  from public,anon,authenticated,service_role;
grant execute on function public.delete_campus_ambassador_application(uuid,text) to authenticated;

commit;
