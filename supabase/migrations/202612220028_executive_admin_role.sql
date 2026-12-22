-- PostgreSQL requires an enum value to be committed before it can be used in
-- profile or invitation updates. Apply 029 only after this migration commits.
alter type public.app_role add value if not exists 'executive_admin';
