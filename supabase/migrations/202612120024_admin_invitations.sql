-- Private invitation ledger. Only trusted server code can read or mutate it.
create table if not exists public.admin_invitations (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid not null references auth.users(id) on delete cascade,
  email text not null,
  display_name text not null,
  role public.app_role not null,
  invited_by uuid not null references auth.users(id),
  invited_by_name text not null,
  kind text not null check (kind in ('new', 'existing')),
  token_digest text not null,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'revoked')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  revoked_at timestamptz
);
create index if not exists admin_invitations_user_status_idx on public.admin_invitations(auth_user_id, status);
alter table public.admin_invitations enable row level security;
revoke all on public.admin_invitations from public, anon, authenticated, service_role;
grant select, insert, update on public.admin_invitations to service_role;
