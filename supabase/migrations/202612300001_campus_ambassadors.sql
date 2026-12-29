begin;

create table public.campus_ambassador_applications (
  id uuid primary key default gen_random_uuid(),
  festival_id uuid not null references public.festivals(id) on delete restrict,
  reference_code text not null unique check (reference_code ~ '^CA-[A-F0-9]{12}$'),
  applicant_name text not null,
  email text not null,
  phone text not null,
  institution text not null,
  facebook_url text not null,
  previous_ambassador boolean not null,
  willing_to_promote boolean not null,
  motivation text not null,
  photo_path text not null unique,
  status text not null default 'pending' check (status in ('pending','in_review','approved','rejected')),
  review_note text not null default '',
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index ca_one_active_application_per_email
  on public.campus_ambassador_applications(festival_id,lower(email))
  where status in ('pending','in_review','approved');
create index ca_applications_festival_status on public.campus_ambassador_applications(festival_id,status,created_at desc);
alter table public.campus_ambassador_applications enable row level security;
revoke all on public.campus_ambassador_applications from public,anon,authenticated,service_role;
grant select,insert,update on public.campus_ambassador_applications to service_role;

create function public.review_campus_ambassador(p_id uuid,p_status text,p_note text)
returns boolean language plpgsql security definer set search_path='' as $$
declare previous public.campus_ambassador_applications%rowtype; updated public.campus_ambassador_applications%rowtype;
begin
  if public.current_admin_role() not in ('editor','executive_admin','super_admin') then raise insufficient_privilege; end if;
  if p_status not in ('pending','in_review','approved','rejected') or length(coalesce(p_note,''))>1000 then
    raise exception 'invalid_review';
  end if;
  select * into previous from public.campus_ambassador_applications where id=p_id for update;
  if not found then return false; end if;
  update public.campus_ambassador_applications set status=p_status,review_note=coalesce(p_note,''),
    reviewed_by=auth.uid(),reviewed_at=now(),updated_at=now() where id=p_id returning * into updated;
  insert into public.audit_logs(actor_id,actor_email,action,entity_type,entity_id,before_data,after_data)
    values(auth.uid(),(select email from auth.users where id=auth.uid()),'review_campus_ambassador',
      'campus_ambassador_applications',p_id,
      jsonb_build_object('status',previous.status,'review_note',previous.review_note),
      jsonb_build_object('status',updated.status,'review_note',updated.review_note));
  return true;
end $$;
revoke all on function public.review_campus_ambassador(uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function public.review_campus_ambassador(uuid,text,text) to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
  values('ca-private','ca-private',false,1048576,array['image/jpeg','image/png','image/webp','image/avif'])
  on conflict (id) do update set public=false,file_size_limit=excluded.file_size_limit,
    allowed_mime_types=excluded.allowed_mime_types;
-- No anon/authenticated storage.objects policy is created for this bucket.

alter table public.festival_registrations
  add column ca_application_id uuid references public.campus_ambassador_applications(id) on delete set null;
grant select (ca_application_id) on public.festival_registrations to authenticated;
create index festival_registration_ca_referral on public.festival_registrations(ca_application_id)
  where ca_application_id is not null;

-- Existing registration creation remains unchanged. Finalizing a verified
-- pending roster links its validated CA reference in the same transaction.
create function public.link_finalized_ca_referral() returns trigger
language plpgsql security definer set search_path='' as $$
declare chosen uuid; festival uuid;
begin
  if new.finalized_id is null or old.finalized_id is not null then return new; end if;
  if coalesce(new.members->0->>'caApplicationId','') !~
      '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return new; end if;
  select id into festival from public.festivals where slug=new.festival_slug;
  select id into chosen from public.campus_ambassador_applications
    where id=(new.members->0->>'caApplicationId')::uuid and festival_id=festival and status='approved';
  if chosen is not null then
    update public.festival_registrations set ca_application_id=chosen
      where id=new.finalized_id or group_id=new.finalized_id;
  end if;
  return new;
end $$;
revoke all on function public.link_finalized_ca_referral() from public,anon,authenticated,service_role;
create trigger pending_festival_ca_referral after update of finalized_id
  on public.pending_festival_registrations for each row
  when (new.finalized_id is not null and old.finalized_id is null)
  execute function public.link_finalized_ca_referral();

commit;
