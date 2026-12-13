-- Auth invitations create an inactive profile through handle_new_user().
-- Do not let that profile gain admin access until a valid invitation is accepted.
create or replace function public.guard_invited_profile_activation()
returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.is_active and not old.is_active
    and (
      exists (select 1 from auth.users as account where account.id = new.id and account.invited_at is not null)
      or exists (select 1 from public.admin_invitations as invitation where invitation.auth_user_id = new.id)
    )
    and not exists (
      select 1 from public.admin_invitations as invitation
      where invitation.auth_user_id = new.id and invitation.status = 'accepted'
    )
  then
    raise exception 'An invited administrator must accept a valid invitation before activation.';
  end if;
  return new;
end;
$$;

drop trigger if exists guard_invited_profile_activation on public.profiles;
create trigger guard_invited_profile_activation
  before update of is_active on public.profiles
  for each row execute function public.guard_invited_profile_activation();
