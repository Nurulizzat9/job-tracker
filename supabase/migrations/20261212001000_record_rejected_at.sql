begin;

alter table public.applications
  add column if not exists rejected_at timestamptz;

create or replace function public.close_rejected_application()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.is_closed := true;
  if tg_op = 'INSERT' then
    new.rejected_at := now();
  elsif old.status is distinct from new.status then
    new.rejected_at := now();
  else
    new.rejected_at := old.rejected_at;
  end if;
  return new;
end;
$$;

drop trigger if exists close_rejected_application on public.applications;
create trigger close_rejected_application
before insert or update of status, is_closed, rejected_at on public.applications
for each row
when (new.status = 'Ditolak')
execute function public.close_rejected_application();

commit;
