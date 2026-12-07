-- Keep existing mentor entries while allowing long, multi-paragraph messages.
begin;
alter table public.homepage_mentors drop constraint homepage_mentor_lengths;
alter table public.homepage_mentors add constraint homepage_mentor_lengths
  check (length(name) <= 120 and length(role_title) <= 120 and length(quote) <= 10000);
commit;
