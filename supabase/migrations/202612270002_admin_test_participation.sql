begin;

-- Additive: all historical registrations remain real. Clients cannot set these
-- columns directly; the authenticated owner-executed RPC below owns creation.
alter table public.festival_registrations
  add column is_test boolean not null default false,
  add column test_created_by uuid references auth.users(id) on delete set null;
grant select (is_test,test_created_by) on public.festival_registrations to authenticated;
create index festival_registration_test_records on public.festival_registrations(festival_id,is_test);

drop index public.festival_active_segment_email_unique;
create unique index festival_active_segment_email_unique
 on public.festival_registrations(festival_id,segment_slug,lower(contact_email))
 where status='registered' and email_verification_state in ('pending','verified')
   and contact_email is not null and not is_test;

-- A security-invoker view retains underlying RLS and column permissions. Public
-- lookup functions execute as their existing trusted owner; visitors receive no
-- direct table/view access. Editorial result search uses the base table and RLS.
create view public.real_festival_registrations with (security_invoker=true) as
 select * from public.festival_registrations where not is_test;
revoke all on public.real_festival_registrations from public,anon,authenticated,service_role;
-- The view is owner-only; invoker result queries filter the base table below.

-- Preserve the installed implementations, including accumulated validation,
-- rate limits and pagination. Only their registration READ source changes.
-- Include renamed roster/transcription wrappers: test contacts must not claim
-- or block a real participant's identity. No INSERT/UPDATE target is replaced.
do $$
declare fn record; definition text; changed text;
begin
 for fn in select p.oid from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where n.nspname='public' and p.prokind='f' and (
   p.proname in ('lookup_festival_card_by_number','lookup_festival_cards_by_contact',
     'festival_lookup_rows','festival_lookup_card','festival_lookup_respond',
     'my_festival_registrations','my_festival_registration_card','registration_email_claim_conflicts','create_pending_festival_registration')
   or p.proname like 'register_festival_roster%'
   or p.proname like 'transcribe_festival_registration%')
 loop
   definition:=pg_get_functiondef(fn.oid);
   changed:=regexp_replace(definition,'(from|join)([[:space:]]+)public\.festival_registrations\y',
     '\1\2public.real_festival_registrations','gi');
   if changed<>definition then execute changed; end if;
 end loop;
end $$;

create or replace function public.find_result_registrations(f uuid,s text,q text) returns table(id uuid,number text,team text,roster jsonb) language sql stable security invoker set search_path='' as $$
 with matches as (select distinct coalesce(r.group_id,r.id) as leader from public.festival_registrations r
 where not r.is_test and public.current_admin_role() in ('editor','super_admin') and r.festival_id=f and r.segment_slug=s
 and (strpos(lower(concat_ws(' ',r.registration_number,r.participant_name,r.team_name,r.institution)),lower(trim(q)))>0))
 select l.id,l.registration_number,l.team_name,jsonb_agg(jsonb_build_object('name',m.participant_name,'institution',m.institution,'grade',m.grade,'category',m.category) order by (m.id=l.id) desc,m.registration_number)
 from matches join public.festival_registrations l on l.id=matches.leader join public.festival_registrations m on coalesce(m.group_id,m.id)=l.id
 where m.festival_id=f and m.segment_slug=s group by l.id,l.registration_number,l.team_name
 having bool_and(not m.is_test and m.status='registered' and coalesce(m.email_verification_state='verified',false))
 order by l.registration_number limit 30;
$$;

create or replace function public.find_result_registrations_page(f uuid, s text, q text, page_offset integer, page_size integer)
returns table(id uuid, number text, team text, roster jsonb)
language sql stable security invoker set search_path='' as $$
  with matches as (
    select distinct coalesce(r.group_id,r.id) as leader
    from public.festival_registrations r
    where not r.is_test and public.current_admin_role() in ('editor','super_admin')
      and r.festival_id=f and r.segment_slug=s
      and strpos(lower(concat_ws(' ',r.registration_number,r.participant_name,r.team_name,r.institution)),lower(trim(q)))>0
  )
  select l.id,l.registration_number,l.team_name,
    jsonb_agg(jsonb_build_object('name',m.participant_name,'institution',m.institution,'grade',m.grade,'category',m.category)
      order by (m.id=l.id) desc,m.registration_number)
  from matches
  join public.festival_registrations l on l.id=matches.leader
  join public.festival_registrations m on coalesce(m.group_id,m.id)=l.id
  where m.festival_id=f and m.segment_slug=s
  group by l.id,l.registration_number,l.team_name
  having bool_and(not m.is_test and m.status='registered' and m.email_verification_state='verified')
  order by l.registration_number,l.id
  limit least(greatest(page_size,1),51) offset greatest(page_offset,0);
$$;

create function public.create_admin_test_registration(p_request uuid,p_festival uuid,p_segment text,
 p_team text,p_project_type text,p_members jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare rules jsonb; member jsonb; leader jsonb; root_id uuid; row_id uuid; existing public.festival_registrations%rowtype;
 fingerprint text; identity_hash text; pos integer:=0; n integer; phone text; expected text; base_category text;
 seen text[]:='{}'; member_key text; created_ids uuid[]:='{}';
begin
 if auth.uid() is null or coalesce(public.current_admin_role()::text,'') not in ('editor','super_admin') then raise insufficient_privilege; end if;
 if p_request is null or p_festival is null or p_segment is null or p_team is null or p_project_type is null
   or jsonb_typeof(p_members) is distinct from 'array' then raise exception 'invalid_roster'; end if;
 fingerprint:=encode(sha256(convert_to(jsonb_build_array(p_festival,p_segment,p_team,p_project_type,p_members)::text,'UTF8')),'hex');
 perform pg_advisory_xact_lock(hashtextextended(p_request::text,0));
 select * into existing from public.festival_registrations where request_id=p_request;
 if found then
   if existing.is_test and existing.test_created_by=auth.uid() and existing.submission_hash=fingerprint then return existing.id; end if;
   raise exception 'retry_changed';
 end if;
 perform 1 from public.festivals where id=p_festival for share;
 select s into rules from public.festivals f cross join lateral jsonb_array_elements(coalesce(f.data->'segments','[]'::jsonb)) s
   where f.id=p_festival and s->>'slug'=p_segment;
 n:=jsonb_array_length(p_members);leader:=p_members->0;
 if rules is null or coalesce(rules->>'registrationMode','') not in ('individual','team') or n not between 1 and 100
   or jsonb_typeof(rules->'eligibleClasses') is distinct from 'array'
   or jsonb_typeof(rules->'categoryRules') is distinct from 'array'
   then raise exception 'invalid_roster'; end if;
 if rules->>'registrationMode'='individual' and (n<>1 or btrim(p_team)<>'') then raise exception 'invalid_roster'; end if;
 if rules->>'registrationMode'='team' and (length(btrim(p_team)) not between 1 and 100 or
   not coalesce((rules->>'minMembers')::int between 1 and (rules->>'maxMembers')::int
     and (rules->>'maxMembers')::int<=100 and n between (rules->>'minMembers')::int and (rules->>'maxMembers')::int,false)) then raise exception 'invalid_roster'; end if;
 for member in select value from jsonb_array_elements(p_members) loop
   pos:=pos+1;
   if length(btrim(coalesce(member->>'name',''))) not between 2 and 120 or length(btrim(coalesce(member->>'institution',''))) not between 2 and 180
     or length(coalesce(member->>'email',''))>254 or coalesce(member->>'email','') !~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
     then raise exception 'invalid_member'; end if;
   expected:=public.club_category_for_class(member->>'grade');
   if expected is null or not coalesce(rules->'eligibleClasses' ? (member->>'grade'),false)
     or not public.club_registration_category_allowed(member->>'category',member->>'grade',rules) then raise exception 'invalid_eligibility'; end if;
   if rules->>'sameInstitution'='true' and lower(btrim(member->>'institution'))<>lower(btrim(leader->>'institution')) then raise exception 'invalid_eligibility'; end if;
   if rules->>'registrationMode'='team' and coalesce(rules->>'allowMixedClasses','false')<>'true'
     and (member->>'grade'<>leader->>'grade' or member->>'category'<>leader->>'category') then raise exception 'invalid_eligibility'; end if;
   if rules->>'registrationKind'='project-display' then
     if base_category is not null and base_category<>expected then raise exception 'invalid_eligibility'; end if;
     base_category:=expected;
     if expected in ('Secondary','Senior') then
       if p_project_type not in ('Mechanical','Non-mechanical','IT') then raise exception 'invalid_project_type'; end if;
     elsif p_project_type<>'' then raise exception 'invalid_project_type'; end if;
   elsif p_project_type<>'' then raise exception 'invalid_project_type'; end if;
   phone:=regexp_replace(btrim(coalesce(member->>'phone','')),'[[:space:]-]','','g');
   if phone like '01%' then phone:='+88'||phone; end if;
   if (pos=1 or phone<>'') and phone !~ '^\+8801[3-9][0-9]{8}$' then raise exception 'invalid_contact_phone'; end if;
   member_key:=lower(regexp_replace(btrim(member->>'name')||'|'||btrim(member->>'institution')||'|'||(member->>'grade'),'[[:space:]]+',' ','g'));
   if member_key=any(seen) then raise exception 'duplicate_member'; end if;
   seen:=array_append(seen,member_key);
   row_id:=gen_random_uuid(); if pos=1 then root_id:=row_id; end if;
   identity_hash:=encode(sha256(convert_to('test:'||row_id::text,'UTF8')),'hex');
   insert into public.festival_registrations(id,festival_id,segment_slug,category,participant_name,institution,
     identity_key,participant_key,request_id,source,team_name,group_id,grade,contact_email,contact_phone,
     project_type,submission_hash,status,email_verification_state,email_verified_at,participation_accepted_at,is_test,test_created_by,recorded_by)
   values(row_id,p_festival,p_segment,member->>'category',btrim(member->>'name'),btrim(member->>'institution'),
     identity_hash,identity_hash,case when pos=1 then p_request else gen_random_uuid() end,'on_spot',btrim(p_team),
     case when rules->>'registrationMode'='team' then root_id end,member->>'grade',lower(btrim(member->>'email')),nullif(phone,''),
     nullif(p_project_type,''),fingerprint,'registered','verified',now(),now(),true,auth.uid(),auth.uid());
   created_ids:=array_append(created_ids,row_id);
 end loop;
 insert into public.audit_logs(actor_id,actor_email,action,entity_type,entity_id,after_data)
 values(auth.uid(),(select email from auth.users where id=auth.uid()),'create_test','festival_registrations',root_id::text,
   jsonb_build_object('is_test',true,'ids',created_ids,'created_by',auth.uid(),'festival_id',p_festival,'segment_slug',p_segment));
 return root_id;
end $$;
revoke all on function public.create_admin_test_registration(uuid,uuid,text,text,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.create_admin_test_registration(uuid,uuid,text,text,text,jsonb) to authenticated;

create function public.delete_admin_test_registration(p_id uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare target public.festival_registrations%rowtype; root_id uuid; ids uuid[]; snapshot jsonb;
begin
 if auth.uid() is null or coalesce(public.current_admin_role()::text,'') not in ('editor','super_admin') then raise insufficient_privilege; end if;
 select * into target from public.festival_registrations where id=p_id;
 if not found then return false; end if;
 if not target.is_test then raise insufficient_privilege; end if;
 root_id:=coalesce(target.group_id,target.id);
 perform 1 from public.festival_registrations where id=root_id or group_id=root_id order by id for update;
 if exists(select 1 from public.festival_registrations where (id=root_id or group_id=root_id) and not is_test) then raise exception 'mixed_test_team'; end if;
 select array_agg(id),jsonb_agg(jsonb_build_object('id',id,'number',registration_number,'created_by',test_created_by)) into ids,snapshot
 from public.festival_registrations where is_test and (id=root_id or group_id=root_id);
 if ids is null then return false; end if;
 insert into public.audit_logs(actor_id,actor_email,action,entity_type,entity_id,before_data)
 values(auth.uid(),(select email from auth.users where id=auth.uid()),'delete_test','festival_registrations',root_id::text,
   jsonb_build_object('is_test',true,'records',snapshot,'removed_by',auth.uid()));
 delete from public.pending_festival_registrations where finalized_id=any(ids);
 -- Result links are forbidden below. Refuse unexpected references instead of
 -- deleting a potentially valuable result snapshot.
 if exists(select 1 from public.festival_results where registration_id=any(ids) or member_ids && ids) then raise exception 'test_has_result_reference'; end if;
 delete from public.festival_registrations where id=any(ids) and is_test;
 return true;
end $$;
revoke all on function public.delete_admin_test_registration(uuid) from public,anon,authenticated,service_role;
grant execute on function public.delete_admin_test_registration(uuid) to authenticated;

-- Cover both registration_id and forged member_ids on drafts AND publication.
create function public.reject_test_result() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from public.festival_registrations where is_test and (id=new.registration_id or id=any(new.member_ids))) then
   raise exception 'Test registrations cannot be added to results';
 end if;
 return new;
end $$;
revoke all on function public.reject_test_result() from public,anon,authenticated,service_role;
create trigger reject_test_result before insert or update on public.festival_results for each row execute function public.reject_test_result();

commit;
