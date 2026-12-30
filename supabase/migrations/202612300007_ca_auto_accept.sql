begin;

-- Email verification is the CA acceptance step. Keep the existing status
-- column for older data and award/referral constraints, but remove manual review.
create function public.accept_verified_campus_ambassador() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.email_verified_at is not null and old.email_verified_at is null then
    new.status := 'approved';
    new.updated_at := now();
  end if;
  return new;
end;
$$;

create trigger accept_verified_campus_ambassador
before update of email_verified_at on public.campus_ambassador_applications
for each row execute function public.accept_verified_campus_ambassador();

-- Existing verified applications become accepted without changing their
-- references, photos, awards, or participant referrals.
update public.campus_ambassador_applications
set status = 'approved', updated_at = now()
where email_verified_at is not null and status <> 'approved';

revoke execute on function public.review_campus_ambassador(uuid,text,text)
  from authenticated;

commit;
