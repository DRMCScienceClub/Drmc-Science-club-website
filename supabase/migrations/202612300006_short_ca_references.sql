begin;

-- Preserve every existing CA reference and accept shorter numeric references
-- for new applications. The unique constraint continues to prevent collisions.
alter table public.campus_ambassador_applications
  drop constraint campus_ambassador_applications_reference_code_check;
alter table public.campus_ambassador_applications
  add constraint campus_ambassador_applications_reference_code_check
  check (reference_code ~ '^CA-([0-9]{8}|[A-F0-9]{12})$');

commit;
