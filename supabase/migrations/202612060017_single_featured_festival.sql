begin;

-- Match the public query's current order: newest publication first, then slug.
-- Existing festival records and publication states are preserved.
update public.festivals set is_featured=false
where is_featured and status<>'published';

with chosen as (
  select id from public.festivals where status='published' and is_featured
  order by published_at desc nulls last, slug asc, id asc limit 1
)
update public.festivals set is_featured=false
where status='published' and is_featured and id not in (select id from chosen);

create function public.keep_single_featured_festival() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.status<>'published' then
    new.is_featured:=false;
    return new;
  end if;
  if new.is_featured then
    perform pg_advisory_xact_lock(hashtextextended('public.festivals.featured',0));
    update public.festivals set is_featured=false
      where is_featured and id is distinct from new.id;
  end if;
  return new;
end $$;
revoke all on function public.keep_single_featured_festival() from public,anon,authenticated,service_role;

create trigger festivals_keep_single_featured
before insert or update of is_featured,status on public.festivals
for each row execute function public.keep_single_featured_festival();

create unique index festivals_one_featured_published
  on public.festivals(is_featured) where is_featured and status='published';

alter table public.festivals add constraint festivals_featured_requires_published
  check (not is_featured or status='published');

commit;
