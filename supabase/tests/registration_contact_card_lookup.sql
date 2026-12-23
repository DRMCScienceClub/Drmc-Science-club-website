-- Apply 202612230002 and 202612240001 first. Run only on disposable/staging
-- Supabase; synthetic fixtures and rate attempts roll back with this transaction.
begin;

do $$ begin
  if has_function_privilege('anon','public.lookup_festival_cards_by_contact(text,text,text,text,integer)','execute')
    or has_function_privilege('authenticated','public.lookup_festival_cards_by_contact(text,text,text,text,integer)','execute')
    or has_table_privilege('anon','public.festival_card_lookup_attempts','select')
    or has_table_privilege('authenticated','public.festival_card_lookup_attempts','select')
  then raise exception 'Public lookup permissions are too broad'; end if;
end $$;

with fest as (
  insert into public.festivals(title,slug,status,published_at,registration_status,data)
  values('Card search fixture','card-search-fixture','published',now(),'open',
    '{"segments":[{"slug":"individual","title":"Individual event"},{"slug":"team","title":"Team event"}]}') returning id
)
insert into public.festival_registrations(
  festival_id,segment_slug,category,participant_name,institution,identity_key,
  request_id,source,grade,contact_email,contact_phone,team_name
)
select id,'individual','Junior','Fixture Individual','Fixture School',repeat('a',64),
  gen_random_uuid(),'online','7','card-search@example.invalid','+8801700000000',null from fest
union all
select id,'team','Junior','Fixture Leader','Fixture School',repeat('b',64),
  gen_random_uuid(),'online','7','card-search@example.invalid','+8801700000000','Fixture Team' from fest;

insert into public.festival_registrations(
  festival_id,segment_slug,category,participant_name,institution,identity_key,
  request_id,source,grade,contact_email,contact_phone,team_name,group_id
)
select festival_id,'team','Junior','Fixture Teammate','Other School',repeat('c',64),
  gen_random_uuid(),'online','7','teammate@example.invalid',null,'Fixture Team',id
from public.festival_registrations where participant_name='Fixture Leader' and segment_slug='team';

do $$
declare result jsonb; one jsonb; leader_number text; before_state text;
begin
  select registration_number into leader_number from public.festival_registrations
    where participant_name='Fixture Leader' and segment_slug='team';
  select email_verification_state into before_state from public.festival_registrations
    where registration_number=leader_number;

  result:=public.lookup_festival_cards_by_contact('email','card-search@example.invalid',repeat('1',64),repeat('2',64),0);
  if result->>'state'<>'ready' or jsonb_array_length(result->'rows')<>2
    then raise exception 'Email search did not return both exact matches'; end if;
  if result::text ~* 'card-search@example.invalid|\\+8801700000000|identity_key|confirmation_ref_hash'
    then raise exception 'Search disclosed private fields'; end if;

  result:=public.lookup_festival_cards_by_contact('phone','+8801700000000',repeat('3',64),repeat('4',64),0);
  if result->>'state'<>'ready' or jsonb_array_length(result->'rows')<>2
    then raise exception 'Phone search did not return both exact matches'; end if;
  result:=public.lookup_festival_cards_by_contact('email','teammate@example.invalid',repeat('5',64),repeat('6',64),0);
  if jsonb_array_length(result->'rows')<>1 or result#>>'{rows,0,team}'<>'Fixture Team'
    then raise exception 'Teammate search did not return its team card'; end if;

  result:=public.lookup_festival_cards_by_contact('email','wrong@example.invalid',repeat('7',64),repeat('8',64),0);
  if result->>'state'<>'ready' or result->'rows'<>'[]'::jsonb
    then raise exception 'Nonmatching contact disclosed a registration'; end if;
  result:=public.lookup_festival_cards_by_contact('phone','not-a-phone',repeat('9',64),repeat('a',64),0);
  if result->>'state'<>'unavailable' then raise exception 'Invalid phone accepted'; end if;

  one:=public.lookup_festival_card_by_number(leader_number,repeat('b',64),repeat('c',64));
  if one->>'state'<>'found' or one#>>'{card,number}'<>leader_number
    or jsonb_array_length(one#>'{card,members}')<>2
    then raise exception 'Exact team card failed'; end if;
  if one::text ~* 'card-search@example.invalid|\\+8801700000000|identity_key'
    then raise exception 'Card disclosed private fields'; end if;
  if (select email_verification_state from public.festival_registrations where registration_number=leader_number)<>before_state
    then raise exception 'Read-only lookup modified participation'; end if;
end $$;
rollback;
