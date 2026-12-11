-- Add explicit date precision without inventing dates for historical records.
alter table public.achievements
  add column if not exists achievement_month smallint check (achievement_month between 1 and 12),
  add column if not exists achievement_day smallint check (achievement_day between 1 and 31),
  add column if not exists display_order integer,
  add column if not exists historical_year_unknown boolean not null default false;

-- Copy only years that were already explicitly stored in the public view model.
update public.achievements
set achievement_year = (data->>'year')::integer
where achievement_year is null
  and (case when data->>'year' ~ '^[0-9]{4}$' then (data->>'year')::integer end) between 1950 and 2200;

update public.achievements
set achievement_month = (data->>'month')::smallint
where achievement_year is not null and achievement_month is null
  and (case when data->>'month' ~ '^[0-9]{1,2}$' then (data->>'month')::integer end) between 1 and 12;

update public.achievements
set achievement_day = (data->>'day')::smallint
where achievement_year is not null and achievement_month is not null and achievement_day is null
  and (case when data->>'day' ~ '^[0-9]{1,2}$' then (data->>'day')::integer end) between 1 and
    extract(day from (make_date(achievement_year, achievement_month, 1) + interval '1 month - 1 day'));

update public.achievements
set display_order = (data->>'displayOrder')::integer
where display_order is null and data->>'displayOrder' ~ '^[0-9]{1,9}$';

-- Existing records with no explicit year may remain published and edited.
update public.achievements
set historical_year_unknown = true
where achievement_year is null;

alter table public.achievements
  add constraint achievements_month_requires_year check (achievement_month is null or achievement_year is not null),
  add constraint achievements_day_requires_month check (achievement_day is null or achievement_month is not null),
  add constraint achievements_real_calendar_day check (
    achievement_day is null or
    extract(day from (make_date(achievement_year, achievement_month, 1) + interval '1 month - 1 day')) >= achievement_day
  ),
  add constraint achievements_published_year check (
    status <> 'published' or achievement_year is not null or historical_year_unknown
  );

create or replace function public.protect_achievement_legacy_year()
returns trigger language plpgsql set search_path = '' as $$
begin
  if (tg_op = 'INSERT' and new.historical_year_unknown)
    or (tg_op = 'UPDATE' and new.historical_year_unknown is distinct from old.historical_year_unknown) then
    if (select auth.role()) is distinct from 'service_role' then
      raise exception 'Historical year status cannot be changed by editors';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.protect_achievement_legacy_year() from public, anon, authenticated;
drop trigger if exists protect_achievement_legacy_year on public.achievements;
create trigger protect_achievement_legacy_year before insert or update on public.achievements
  for each row execute function public.protect_achievement_legacy_year();

-- Existing table grants and RLS policies remain unchanged; no new table is exposed.
