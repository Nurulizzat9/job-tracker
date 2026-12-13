begin;

alter table public.applications
  drop constraint applications_status_check,
  add constraint applications_status_check
  check (
    status in ('Disimpan', 'Dipohon', 'Saringan', 'Temuduga', 'Tawaran', 'Ditolak')
    or status ~ '^custom_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  );

commit;
