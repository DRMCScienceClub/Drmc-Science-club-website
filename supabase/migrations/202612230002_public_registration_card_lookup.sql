begin;

-- Store only keyed hashes of attempted numbers and client addresses. No
-- registration details or raw lookup numbers are retained in the rate log.
create table public.festival_card_lookup_attempts (
  id bigint generated always as identity primary key,
  ip_key text not null,
  number_key text not null,
  created_at timestamptz not null default now()
);
create index festival_card_lookup_attempts_ip on public.festival_card_lookup_attempts(ip_key,created_at desc);
create index festival_card_lookup_attempts_number on public.festival_card_lookup_attempts(number_key,created_at desc);
create index festival_card_lookup_attempts_created on public.festival_card_lookup_attempts(created_at);
alter table public.festival_card_lookup_attempts enable row level security;
revoke all on public.festival_card_lookup_attempts from public,anon,authenticated,service_role;
-- Only the owner-executed function can read or write the attempt log.

create function public.lookup_festival_card_by_number(p_number text,p_ip_key text,p_number_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare target public.festival_registrations%rowtype; leader public.festival_registrations%rowtype;
  answer jsonb; card_status text;
begin
  if p_number !~ '^[A-Z0-9]{10,20}$' or length(p_ip_key)<>64 or length(p_number_key)<>64 then
    return jsonb_build_object('state','not_found');
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_ip_key,0));
  perform pg_advisory_xact_lock(hashtextextended(p_number_key,1));
  delete from public.festival_card_lookup_attempts where created_at<now()-interval '1 day';
  if (select count(*) from public.festival_card_lookup_attempts where ip_key=p_ip_key and created_at>now()-interval '1 minute')>=10
    or (select count(*) from public.festival_card_lookup_attempts where ip_key=p_ip_key and created_at>now()-interval '1 hour')>=60
    or (select count(*) from public.festival_card_lookup_attempts where number_key=p_number_key and created_at>now()-interval '1 hour')>=8
  then return jsonb_build_object('state','limited'); end if;
  insert into public.festival_card_lookup_attempts(ip_key,number_key) values(p_ip_key,p_number_key);
  select * into target from public.festival_registrations where registration_number=p_number;
  if not found then return jsonb_build_object('state','not_found'); end if;
  select * into leader from public.festival_registrations where id=coalesce(target.group_id,target.id);
  if not found then return jsonb_build_object('state','not_found'); end if;
  select case
    when bool_or(m.status='cancelled') then 'Cancelled'
    when bool_and(m.status='registered' and m.email_verification_state='verified' and m.participation_accepted_at is not null) then 'Confirmed'
    else 'Pending confirmation' end into card_status
  from public.festival_registrations m where m.id=leader.id or m.group_id=leader.id;
  select jsonb_build_object(
    'festival',f.title,
    'segment',coalesce((select s->>'title' from jsonb_array_elements(coalesce(f.data->'segments','[]'::jsonb)) s where s->>'slug'=leader.segment_slug limit 1),leader.segment_slug),
    'number',target.registration_number,'team',leader.team_name,'status',card_status,
    'venue',nullif(f.data->>'venue',''),
    'schedule',(select jsonb_build_object('date',day->>'date','time',item->>'time','venue',item->>'venue')
      from jsonb_array_elements(coalesce(f.data->'schedule','[]'::jsonb)) day
      cross join lateral jsonb_array_elements(coalesce(day->'items','[]'::jsonb)) item
      where item->>'segmentSlug'=leader.segment_slug limit 1),
    'members',(select coalesce(jsonb_agg(jsonb_build_object('name',m.participant_name,'institution',m.institution,'grade',m.grade,'category',m.category)
      order by case when m.id=leader.id then 0 else 1 end,m.created_at,m.id),'[]'::jsonb)
      from public.festival_registrations m where m.id=leader.id or m.group_id=leader.id)
  ) into answer from public.festivals f where f.id=leader.festival_id;
  return jsonb_build_object('state','found','card',answer);
end $$;
revoke all on function public.lookup_festival_card_by_number(text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.lookup_festival_card_by_number(text,text,text) to service_role;

commit;
