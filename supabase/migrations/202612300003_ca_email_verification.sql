begin;

alter table public.campus_ambassador_applications
  add column email_verified_at timestamptz,
  add column email_verification_token_hash text check (email_verification_token_hash ~ '^[a-f0-9]{64}$'),
  add column email_verification_expires_at timestamptz,
  add column email_verification_requested_at timestamptz,
  add column email_verification_sent_at timestamptz;

create unique index ca_email_verification_token_unique
  on public.campus_ambassador_applications(email_verification_token_hash)
  where email_verification_token_hash is not null;

-- Existing approved applications stay untouched. New approvals require a verified email.
create function public.require_verified_ca_approval() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.status = 'approved'
     and (tg_op = 'INSERT' or old.status is distinct from 'approved')
     and new.email_verified_at is null then
    raise exception 'Verify the applicant email before approval';
  end if;
  return new;
end;
$$;

create trigger require_verified_ca_approval
before insert or update of status on public.campus_ambassador_applications
for each row execute function public.require_verified_ca_approval();

commit;
