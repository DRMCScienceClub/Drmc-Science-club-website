begin;
alter table public.festival_registrations
  add column attendance text not null default 'unmarked' check (attendance in ('unmarked','present','absent')),
  add column internal_remarks text not null default '' check (length(internal_remarks)<=1000),
  add column revision integer not null default 0,
  add column sheet_reference text check (sheet_reference ~ '^[A-F0-9]{8}$'),
  add column sheet_serial integer check (sheet_serial between 1 and 1000500),
  add column recorded_by uuid references auth.users(id) on delete set null,
  add column reviewed_by uuid references auth.users(id) on delete set null,
  add column reviewed_at timestamptz,
  add constraint festival_paper_reference_pair check ((sheet_reference is null) = (sheet_serial is null)),
  add unique (festival_id,sheet_reference,sheet_serial);
grant select (attendance,internal_remarks,revision,sheet_reference,sheet_serial,source)
  on public.festival_registrations to authenticated;

create function public.review_festival_registration(p_id uuid,p_revision integer,p_attendance text,p_remarks text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  if coalesce(public.current_admin_role()::text,'') not in ('editor','super_admin') then
    raise insufficient_privilege;
  end if;
  update public.festival_registrations set attendance=p_attendance, internal_remarks=trim(p_remarks),
    reviewed_by=auth.uid(), reviewed_at=now(), revision=revision+1
    where id=p_id and revision=p_revision and status='registered';
  return found;
end $$;

create function public.transcribe_festival_registration(p_festival uuid,p_segment text,p_name text,
  p_institution text,p_team text,p_sheet text,p_serial integer,p_confirm boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  category_value text;
  new_id uuid := gen_random_uuid();
begin
  if coalesce(public.current_admin_role()::text,'') not in ('editor','super_admin') then
    raise insufficient_privilege;
  end if;
  if p_sheet is null or p_serial is null then raise exception 'paper_reference_required'; end if;
  -- Serialize paper entries for the festival, including concurrent duplicate checks.
  perform 1 from public.festivals where id=p_festival for update;
  select category into category_value from public.festival_segments where festival_id=p_festival and slug=p_segment;
  if not found then
    select coalesce(s->>'category','') into category_value from public.festivals f
      cross join lateral jsonb_array_elements(f.data->'segments') s
      where f.id=p_festival and s->>'slug'=p_segment
      and not exists(select 1 from public.festival_segments where festival_id=f.id);
    if not found then raise exception 'invalid_segment'; end if;
  end if;
  if exists(select 1 from public.festival_registrations where festival_id=p_festival and sheet_reference=p_sheet and sheet_serial=p_serial)
    then raise exception 'paper_row_used'; end if;
  if not coalesce(p_confirm,false) and exists(select 1 from public.festival_registrations
    where festival_id=p_festival and segment_slug=p_segment
      and lower(regexp_replace(trim(participant_name),'[[:space:]]+',' ','g')) =
          lower(regexp_replace(trim(p_name),'[[:space:]]+',' ','g'))
      and lower(regexp_replace(trim(institution),'[[:space:]]+',' ','g')) =
          lower(regexp_replace(trim(p_institution),'[[:space:]]+',' ','g')))
    then raise exception 'possible_duplicate'; end if;
  insert into public.festival_registrations(id,festival_id,segment_slug,category,participant_name,
    institution,team_name,request_id,identity_key,source,sheet_reference,sheet_serial,recorded_by)
    values(new_id,p_festival,p_segment,category_value,trim(p_name),trim(p_institution),trim(p_team),
      gen_random_uuid(),encode(sha256(convert_to(new_id::text,'UTF8')),'hex'),'on_spot',p_sheet,p_serial,auth.uid());
  return new_id;
end $$;
revoke all on function public.review_festival_registration(uuid,integer,text,text),
  public.transcribe_festival_registration(uuid,text,text,text,text,text,integer,boolean)
  from public,anon,service_role,authenticated;
grant execute on function public.review_festival_registration(uuid,integer,text,text),
  public.transcribe_festival_registration(uuid,text,text,text,text,text,integer,boolean)
  to authenticated;
commit;
