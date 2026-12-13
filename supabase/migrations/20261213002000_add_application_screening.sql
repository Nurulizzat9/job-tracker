begin;

alter table public.applications
  add column if not exists screening jsonb
  check (screening is null or jsonb_typeof(screening) = 'object');

commit;
