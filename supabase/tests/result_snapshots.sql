-- Run after 020 on an isolated database.
begin;
do $$
declare f uuid; r uuid; before_edit jsonb;
begin
 insert into public.festivals(title,slug,data) values('Synthetic festival','result-test-'||gen_random_uuid(),
 '{"segments":[{"slug":"project","title":"Project"}]}') returning id into f;
 insert into public.festival_results(festival_id,segment_slug,result_type,recipient,position,members,awards,private_note,status)
 values(f,'project','team','Example team','Gold',array['First','Second','Third','Fourth'],array['Special award'],'Internal draft','draft') returning id into r;
 select to_jsonb(x) into before_edit from public.festival_results x where id=r;
 update public.festivals set title='Updated synthetic festival',starts_at=now() where id=f;
 if (select to_jsonb(x) from public.festival_results x where id=r) is distinct from before_edit then
  raise exception 'Festival edit changed its result';
 end if;
 if has_column_privilege('anon','public.festival_results','private_note','select') or
 has_column_privilege('anon','public.festival_results','registration_id','select') or
 has_function_privilege('anon','public.find_result_registrations(uuid,text,text)','execute') then
  raise exception 'Public role can read private result information';
 end if;
end $$;
rollback;
