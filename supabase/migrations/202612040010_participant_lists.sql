begin;
alter table public.festival_registrations
  add column status text not null default 'registered' check (status in ('registered','cancelled')),
  add column team_name text not null default '' check (length(team_name)<=100),
  add column participant_key text check (participant_key ~ '^[a-f0-9]{64}$');

grant select (id,festival_id,segment_slug,category,participant_name,institution,
  created_at,status,team_name,participant_key) on public.festival_registrations to authenticated;
create policy participants_editor_read on public.festival_registrations for select to authenticated
  using (public.current_admin_role() in ('super_admin','editor'));

-- Reuse 009's validation, rate limit, duplicate detection and transaction.
create function public.register_festival_participant_v2(
  p_festival text,p_segment text,p_name text,p_institution text,p_identity_key text,
  p_request_id uuid,p_rate_key text,p_participant_key text,p_team text
) returns uuid language plpgsql security definer set search_path='' as $$
declare receipt uuid;
begin
  receipt := public.register_festival_participant(p_festival,p_segment,p_name,p_institution,
    p_identity_key,p_request_id,p_rate_key);
  update public.festival_registrations set participant_key=p_participant_key,team_name=trim(p_team)
    where id=receipt and participant_key is null;
  return receipt;
end $$;
revoke all on function public.register_festival_participant_v2(text,text,text,text,text,uuid,text,text,text)
  from public,anon,authenticated;
grant execute on function public.register_festival_participant_v2(text,text,text,text,text,uuid,text,text,text)
  to service_role;
commit;
