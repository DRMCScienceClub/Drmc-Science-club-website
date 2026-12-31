begin;

-- Keep the older email-claim lookup on non_desk_registration_cards. This
-- separate read source admits only completed desk submissions to the public
-- number/contact card flows. Read the base table because the older real-row
-- view was created before desk_confirmed_at and does not expose that column.
create view public.findable_registration_cards with (security_invoker=true) as
  select * from public.festival_registrations
  where not is_test and (email_verification_state <> 'desk'
    or (email_verification_state='desk' and status='registered' and desk_confirmed_at is not null));
revoke all on public.findable_registration_cards from public,anon,authenticated,service_role;

-- Preserve the existing exact-number throttles. A confirmed spot card uses
-- the same public display fields and print page as a confirmed online card.
create or replace function public.lookup_festival_card_by_number(p_number text,p_ip_key text,p_number_key text)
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
  select * into target from public.findable_registration_cards where registration_number=p_number;
  if not found then return jsonb_build_object('state','not_found'); end if;
  select * into leader from public.real_festival_registrations where id=coalesce(target.group_id,target.id);
  if not found then return jsonb_build_object('state','not_found'); end if;
  select case
    when bool_or(m.status='cancelled') then 'Cancelled'
    when bool_and(m.status='registered' and m.email_verification_state in ('verified','desk')
      and m.participation_accepted_at is not null) then 'Confirmed'
    else 'Pending confirmation' end into card_status
  from public.real_festival_registrations m where m.id=leader.id or m.group_id=leader.id;
  select jsonb_build_object(
    'festival',f.title,
    'segment',coalesce((select s->>'title' from jsonb_array_elements(coalesce(f.data->'segments','[]'::jsonb)) s where s->>'slug'=leader.segment_slug limit 1),leader.segment_slug),
    'number',target.registration_number,'team',leader.team_name,'status',card_status,
    'venue',nullif(f.data->>'venue',''),'selectedOlympiads',target.selected_olympiads,
    'schedule',(select jsonb_build_object('date',day->>'date','time',item->>'time','venue',item->>'venue')
      from jsonb_array_elements(coalesce(f.data->'schedule','[]'::jsonb)) day
      cross join lateral jsonb_array_elements(coalesce(day->'items','[]'::jsonb)) item
      where item->>'segmentSlug'=leader.segment_slug limit 1),
    'members',(select coalesce(jsonb_agg(jsonb_build_object('name',m.participant_name,'institution',m.institution,
      'grade',m.grade,'category',m.category,'number',m.registration_number,'isLeader',m.id=leader.id)
      order by case when m.id=target.id then 0 when m.id=leader.id then 1 else 2 end,m.created_at,m.id),'[]'::jsonb)
      from public.real_festival_registrations m where m.id=leader.id or m.group_id=leader.id)
  ) into answer from public.festivals f where f.id=leader.festival_id;
  return jsonb_build_object('state','found','card',answer);
end $$;
revoke all on function public.lookup_festival_card_by_number(text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.lookup_festival_card_by_number(text,text,text) to service_role;

-- Keep the existing exact-contact validation, pagination and rate limits.
create or replace function public.lookup_festival_cards_by_contact(
  p_kind text,p_lookup text,p_ip_key text,p_lookup_key text,p_page integer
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
        when exists(select 1 from public.real_festival_registrations member
          where (member.id=leader.id or member.group_id=leader.id) and member.status='cancelled') then 'Cancelled'
        when not exists(select 1 from public.real_festival_registrations member
          where (member.id=leader.id or member.group_id=leader.id)
            and (member.status<>'registered' or member.email_verification_state not in ('verified','desk')
              or member.participation_accepted_at is null)) then 'Confirmed'
        else 'Pending confirmation'
      end as card_status
    from public.findable_registration_cards r
      join public.real_festival_registrations leader on leader.id=coalesce(r.group_id,r.id)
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

notify pgrst, 'reload schema';
commit;
