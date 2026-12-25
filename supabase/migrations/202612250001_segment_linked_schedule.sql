-- Keep the existing schedule and policies; add precise timing to the existing relation.
alter table public.festival_schedule_items
  add column if not exists start_at timestamptz,
  add column if not exists end_at timestamptz,
  add column if not exists span_kind text not null default 'session';

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'festival_schedule_time_order') then
    alter table public.festival_schedule_items add constraint festival_schedule_time_order
      check ((start_at is null and end_at is null) or
             (start_at is not null and end_at is not null and end_at > start_at));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'festival_schedule_span_kind') then
    alter table public.festival_schedule_items add constraint festival_schedule_span_kind
      check (span_kind in ('session', 'continuous'));
  end if;
end $$;

-- Backfill JSON IDs only from the existing (festival_id, slug) unique relationship.
-- Typos and ambiguous/missing legacy slugs remain untouched for administrator review.
do $$
declare
  festival record;
  segments jsonb;
  schedule jsonb;
  segment_id uuid;
  segment_slug text;
  day_index integer;
  item_index integer;
  segment_index integer;
  items jsonb;
begin
  for festival in select id, data from public.festivals loop
    segments := coalesce(festival.data->'segments', '[]'::jsonb);
    schedule := coalesce(festival.data->'schedule', '[]'::jsonb);
    if jsonb_typeof(segments) <> 'array' or jsonb_typeof(schedule) <> 'array' then continue; end if;
    for segment_index in 0..jsonb_array_length(segments)-1 loop
      segment_slug := segments->segment_index->>'slug';
      select id into segment_id from public.festival_segments
        where festival_id = festival.id and slug = segment_slug;
      if segment_id is not null then
        segments := jsonb_set(segments, array[segment_index::text, 'id'], to_jsonb(segment_id::text), true);
      end if;
    end loop;
    for day_index in 0..jsonb_array_length(schedule)-1 loop
      items := schedule->day_index->'items';
      if jsonb_typeof(items) <> 'array' then continue; end if;
      for item_index in 0..jsonb_array_length(items)-1 loop
        if coalesce(items->item_index->>'segmentId', '') <> '' then continue; end if;
        segment_slug := items->item_index->>'segmentSlug';
        if segment_slug is null or segment_slug = '' then continue; end if;
        select id into segment_id from public.festival_segments
          where festival_id = festival.id and slug = segment_slug;
        if segment_id is not null then
          schedule := jsonb_set(schedule, array[day_index::text, 'items', item_index::text, 'segmentId'], to_jsonb(segment_id::text), true);
        end if;
      end loop;
    end loop;
    if segments is distinct from festival.data->'segments' or schedule is distinct from festival.data->'schedule' then
      update public.festivals set data = jsonb_set(jsonb_set(data, '{segments}', segments), '{schedule}', schedule)
        where id = festival.id;
    end if;
  end loop;
end $$;
