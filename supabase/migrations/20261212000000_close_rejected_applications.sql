begin;

alter table public.applications
  drop constraint if exists applications_status_check,
  add constraint applications_status_check
    check (status in ('Disimpan', 'Dipohon', 'Temuduga', 'Tawaran', 'Ditolak'));

create or replace function public.close_rejected_application()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.is_closed := true;
  return new;
end;
$$;

drop trigger if exists close_rejected_application on public.applications;
create trigger close_rejected_application
before insert or update of status, is_closed on public.applications
for each row
when (new.status = 'Ditolak')
execute function public.close_rejected_application();

update public.applications
set is_closed = true
where status = 'Ditolak' and not is_closed;

commit;
