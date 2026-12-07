-- Homepage mentors: public visitors see published entries only.
begin;

create table public.homepage_mentors (
  position text primary key check (position in ('principal', 'chief_moderator', 'moderator')),
  name text not null default '',
  role_title text not null default '',
  quote text not null default '',
  portrait_media_id uuid references public.media_assets(id) on delete set null,
  portrait_url text,
  portrait_x smallint not null default 50 check (portrait_x between 0 and 100),
  portrait_y smallint not null default 35 check (portrait_y between 0 and 100),
  display_order smallint not null check (display_order between 1 and 3),
  status text not null default 'draft' check (status in ('draft', 'published')),
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint homepage_mentor_published_complete check (
    status = 'draft' or (length(btrim(name)) > 0 and length(btrim(role_title)) > 0 and length(btrim(quote)) > 0)
  ),
  constraint homepage_mentor_lengths check (length(name) <= 120 and length(role_title) <= 120 and length(quote) <= 280)
);

create function public.validate_homepage_mentor_portrait()
returns trigger language plpgsql security definer set search_path = '' as $$
declare media_record record;
begin
  if new.portrait_media_id is null then
    if new.portrait_url is not null then raise exception 'Portrait URL requires a media asset'; end if;
    return new;
  end if;
  select bucket, status, mime_type, public_url into media_record
    from public.media_assets where id = new.portrait_media_id;
  if not found or media_record.mime_type not like 'image/%' then
    raise exception 'Portrait must reference an image asset';
  end if;
  if media_record.bucket = 'cms-staging' and media_record.status = 'draft' and new.status = 'draft' and new.portrait_url is null then
    return new;
  end if;
  if media_record.bucket = 'cms-public' and media_record.status = 'published' and new.portrait_url = media_record.public_url then
    return new;
  end if;
  raise exception 'Portrait must be staged privately or use its approved public URL';
end;
$$;
revoke all on function public.validate_homepage_mentor_portrait() from public, anon, authenticated;
create trigger validate_homepage_mentor_portrait_before_write
  before insert or update on public.homepage_mentors
  for each row execute function public.validate_homepage_mentor_portrait();

insert into public.homepage_mentors (position, display_order) values
  ('principal', 1), ('chief_moderator', 2), ('moderator', 3);

insert into public.site_settings (key, value, description)
values ('homepage_mentors_enabled', '{"enabled":false}'::jsonb, 'Show published homepage mentors.')
on conflict (key) do nothing;

alter table public.homepage_mentors enable row level security;
revoke all on public.homepage_mentors from public, anon, authenticated, service_role;
grant select on public.homepage_mentors to anon;
grant select, update on public.homepage_mentors to authenticated;
grant select on public.site_settings to anon;
-- RLS limits anonymous site_settings reads to named public keys.
create policy homepage_mentors_public_read on public.homepage_mentors
  for select to anon using (status = 'published');
create policy homepage_mentors_admin_read on public.homepage_mentors
  for select to authenticated using (public.is_active_admin());
create policy homepage_mentors_editor_update on public.homepage_mentors
  for update to authenticated
  using (public.current_admin_role() in ('super_admin', 'editor'))
  with check (public.current_admin_role() in ('super_admin', 'editor'));
create policy homepage_mentors_enabled_public_read on public.site_settings
  for select to anon using (key = 'homepage_mentors_enabled');

commit;
