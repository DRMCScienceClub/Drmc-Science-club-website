begin;

-- Contact searches share the private participant-card attempt log. Raw contact
-- values are used only for the lookup; the log retains keyed hashes alone.
create index if not exists ca_lookup_email
  on public.campus_ambassador_applications (lower(email), created_at desc);
create index if not exists ca_lookup_phone
  on public.campus_ambassador_applications (phone, created_at desc);

create function public.lookup_campus_ambassador_by_contact(
  p_kind text, p_lookup text, p_ip_key text, p_lookup_key text, p_page integer
) returns jsonb language plpgsql security definer set search_path='' as $$
declare page_rows jsonb; has_more boolean;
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
      'kind','ca','festival',m.festival,'segment','Campus Ambassador',
      'participant','','team','','category','',
      'number',m.reference_code,
      'status',case when m.email_verified_at is null then 'Pending email verification' else 'Email verified' end
    ) order by m.created_at desc,m.id desc) filter (where m.rn<=10),'[]'::jsonb),
    coalesce(bool_or(m.rn=11),false)
  into page_rows,has_more
  from (
    select found.*,row_number() over(order by found.created_at desc,found.id desc) rn
    from (
      select a.id,a.created_at,a.reference_code,a.email_verified_at,f.title as festival
      from public.campus_ambassador_applications a
      join public.festivals f on f.id=a.festival_id
      where (p_kind='email' and lower(a.email)=p_lookup)
         or (p_kind='phone' and a.phone=p_lookup)
      order by a.created_at desc,a.id desc
      limit 11 offset (p_page*10)
    ) found
  ) m;
  return jsonb_build_object('state','ready','rows',page_rows,'hasMore',has_more);
end $$;

revoke all on function public.lookup_campus_ambassador_by_contact(text,text,text,text,integer)
  from public,anon,authenticated,service_role;
grant execute on function public.lookup_campus_ambassador_by_contact(text,text,text,text,integer) to service_role;

commit;
