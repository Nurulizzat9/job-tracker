begin;

alter table public.applications
  add column if not exists stage_reached_at jsonb not null default '{}'::jsonb,
  drop constraint if exists applications_status_check,
  add constraint applications_status_check
    check (status in ('Disimpan', 'Dipohon', 'Saringan', 'Temuduga', 'Tawaran', 'Ditolak'));

-- A null date records a known stage without inventing its historical date.
update public.applications
set stage_reached_at = stage_reached_at || jsonb_build_object(status, null::timestamptz)
where status in ('Dipohon', 'Saringan', 'Temuduga', 'Tawaran')
  and not (stage_reached_at ? status);

create or replace function public.record_application_stage_dates()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  stage_changed boolean := true;
  was_closed boolean := false;
begin
  if tg_op = 'INSERT' then
    new.stage_reached_at := '{}'::jsonb;
    new.rejected_at := null;
  else
    stage_changed := old.status is distinct from new.status;
    was_closed := old.is_closed;
    new.stage_reached_at := old.stage_reached_at;
    new.rejected_at := old.rejected_at;
  end if;

  if new.status = 'Ditolak' then
    new.is_closed := true;
    if stage_changed then
      new.rejected_at := now();
    end if;
  elsif stage_changed and new.status <> 'Disimpan' then
    new.stage_reached_at := jsonb_set(
      new.stage_reached_at, array[new.status], to_jsonb(now())
    );
  end if;

  if new.is_closed and not was_closed then
    new.stage_reached_at := jsonb_set(
      new.stage_reached_at, array['Closed'], to_jsonb(now())
    );
  end if;

  return new;
end;
$$;

drop trigger if exists close_rejected_application on public.applications;
drop trigger if exists record_application_stage_dates on public.applications;

create trigger record_application_stage_dates
before insert or update of status, is_closed, rejected_at, stage_reached_at on public.applications
for each row execute function public.record_application_stage_dates();

commit;
