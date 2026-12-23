begin;

-- Contact searches share the private attempt log with registration-number lookup.
-- Raw email addresses and phone numbers are never written to this log.
create index if not exists festival_registrations_lookup_email
  on public.festival_registrations (lower(contact_email)) where contact_email is not null;
create index if not exists festival_registrations_lookup_phone
  on public.festival_registrations (contact_phone) where contact_phone is not null;

create function public.lookup_festival_cards_by_contact(
  p_kind text, p_lookup text, p_ip_key text, p_lookup_key text, p_page integer
) returns jsonb language plpgsql security definer set search_path='' as $$
declare matches jsonb; page_rows jsonb;
begin
  if p_kind not in ('email','phone') or p_page is null or p_page not between 0 and 7
    or p_ip_key !~ '^[a-f0-9]{64}$' or p_lookup_key !~ '^[a-f0-9]{64}$'
    or (p_kind='email' and (length(p_lookup)>254 or p_lookup !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' or p_lookup<>lower(p_lookup)))
    or (p_kind='phone' and p_lookup !~ '^\+8801[3-9][0-9]{8}$')
  then return jsonb_build_object('state','unavailable'); end if;

  perform pg_advisory_xact_lock(hashtextextended(p_ip_key,0));
  perform pg_advisory_xact_lock(hashtextextended(p_lookup_key,1));
  delete from public.festival_card_lookup_attempts where created_at<now()-interval '1 day';
  if (select count(*) from public.festival_card_lookup_attempts where ip_key=p_ip_key and created_at>now()-interval '1 minute')>=6
    or (select count(*) from public.festival_card_lookup_attempts where ip_key=p_ip_key and created_at>now()-interval '1 hour')>=30
    or (select count(*) from public.festival_card_lookup_attempts where number_key=p_lookup_key and created_at>now()-interval '1 hour')>=8
  then return jsonb_build_object('state','unavailable'); end if;
  insert into public.festival_card_lookup_attempts(ip_key,number_key) values(p_ip_key,p_lookup_key);

  select coalesce(jsonb_agg(jsonb_build_object(
    'festival',found.festival,'segment',found.segment,'participant',found.participant,
    'team',found.team,'category',found.category,'number',found.number,'status',found.card_status
  ) order by found.created_at desc,found.id desc),'[]'::jsonb) into matches
  from (
    select r.id,r.created_at,r.participant_name as participant,r.registration_number as number,
      r.category,f.title as festival,coalesce(leader.team_name,'') as team,
      coalesce((select segment->>'title' from jsonb_array_elements(coalesce(f.data->'segments','[]'::jsonb)) segment
        where segment->>'slug'=r.segment_slug limit 1),r.segment_slug) as segment,
      case
        when exists(select 1 from public.festival_registrations member
          where (member.id=leader.id or member.group_id=leader.id) and member.status='cancelled') then 'Cancelled'
        when not exists(select 1 from public.festival_registrations member
          where (member.id=leader.id or member.group_id=leader.id)
            and (member.status<>'registered' or member.email_verification_state<>'verified' or member.participation_accepted_at is null)) then 'Confirmed'
        else 'Pending confirmation'
      end as card_status
    from public.festival_registrations r
      join public.festival_registrations leader on leader.id=coalesce(r.group_id,r.id)
      join public.festivals f on f.id=r.festival_id
    where (p_kind='email' and lower(r.contact_email)=p_lookup)
       or (p_kind='phone' and r.contact_phone=p_lookup)
    order by r.created_at desc,r.id desc
    limit 11 offset (p_page*10)
  ) found;

  select coalesce(jsonb_agg(value order by ordinal),'[]'::jsonb) into page_rows
    from jsonb_array_elements(matches) with ordinality as item(value,ordinal) where ordinal<=10;
  return jsonb_build_object('state','ready','rows',page_rows,'hasMore',jsonb_array_length(matches)>10);
end $$;
revoke all on function public.lookup_festival_cards_by_contact(text,text,text,text,integer)
  from public,anon,authenticated,service_role;
grant execute on function public.lookup_festival_cards_by_contact(text,text,text,text,integer) to service_role;

commit;
