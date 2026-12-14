-- Retain invitation history while clearly invalidating links replaced by a resend.
alter table public.admin_invitations
  drop constraint if exists admin_invitations_status_check;
alter table public.admin_invitations
  add constraint admin_invitations_status_check
  check (status in ('pending', 'accepted', 'revoked', 'superseded'));
