begin;

create table public.campus_ambassador_awards (
  id uuid primary key default gen_random_uuid(),
  festival_id uuid not null references public.festivals(id) on delete restrict,
  application_id uuid not null unique references public.campus_ambassador_applications(id) on delete restrict,
  recipient text not null check (length(btrim(recipient)) between 2 and 120),
  institution text not null,
  award text not null check (length(btrim(award)) between 2 and 120),
  status text not null default 'draft' check (status in ('draft','published')),
  updated_at timestamptz not null default now()
);
create index ca_awards_public_list on public.campus_ambassador_awards(festival_id,status);
alter table public.campus_ambassador_awards enable row level security;
revoke all on public.campus_ambassador_awards from public,anon,authenticated,service_role;
grant select (festival_id,recipient,institution,award,status) on public.campus_ambassador_awards to anon;
grant select on public.campus_ambassador_awards to service_role;
create policy ca_awards_public_read on public.campus_ambassador_awards for select to anon
  using (status='published' and exists (
    select 1 from public.festivals f where f.id=festival_id and f.status='published' and f.published_at<=now()
  ));
create function public.unpublish_ineligible_ca_award() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.status<>'approved' then
    update public.campus_ambassador_awards set status='draft',updated_at=now() where application_id=new.id and status='published';
  end if;
  return new;
end $$;
revoke all on function public.unpublish_ineligible_ca_award() from public,anon,authenticated,service_role;
create trigger ca_award_requires_approval after update of status on public.campus_ambassador_applications
  for each row when (new.status<>'approved') execute function public.unpublish_ineligible_ca_award();

create function public.save_campus_ambassador_award(p_application uuid,p_award text,p_publish boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare applicant public.campus_ambassador_applications%rowtype;
begin
  if coalesce(public.current_admin_role()::text,'') not in ('editor','executive_admin','super_admin') then raise insufficient_privilege; end if;
  select * into applicant from public.campus_ambassador_applications where id=p_application for update;
  if not found then return false; end if;
  if nullif(btrim(coalesce(p_award,'')),'') is null then
    delete from public.campus_ambassador_awards where application_id=p_application;
  else
    if length(btrim(p_award))>120 or (p_publish and applicant.status<>'approved') then raise exception 'invalid_ca_award'; end if;
    insert into public.campus_ambassador_awards(festival_id,application_id,recipient,institution,award,status)
      values(applicant.festival_id,applicant.id,applicant.applicant_name,applicant.institution,btrim(p_award),
        case when p_publish then 'published' else 'draft' end)
      on conflict (application_id) do update set recipient=excluded.recipient,institution=excluded.institution,
        award=excluded.award,status=excluded.status,updated_at=now();
  end if;
  insert into public.audit_logs(actor_id,actor_email,action,entity_type,entity_id,after_data)
    values(auth.uid(),(select email from auth.users where id=auth.uid()),'save_ca_award',
      'campus_ambassador_awards',p_application::text,jsonb_build_object('award',p_award,'published',p_publish));
  return true;
end $$;
revoke all on function public.save_campus_ambassador_award(uuid,text,boolean) from public,anon,authenticated,service_role;
grant execute on function public.save_campus_ambassador_award(uuid,text,boolean) to authenticated;

commit;
