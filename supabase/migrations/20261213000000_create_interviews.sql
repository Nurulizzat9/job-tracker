begin;

create table public.interviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  application_id uuid not null references public.applications(id) on delete cascade,
  round text not null check (btrim(round) <> ''),
  interview_date date not null,
  starts_at time not null,
  ends_at time check (ends_at > starts_at),
  location text,
  attendees text,
  checklist jsonb not null default '[]'::jsonb check (jsonb_typeof(checklist) = 'array'),
  outcome text check (outcome in ('Advanced', 'Offer received', 'Not selected', 'Cancelled'))
);

create index interviews_user_date_idx on public.interviews (user_id, interview_date);
create index interviews_application_idx on public.interviews (application_id);
alter table public.interviews enable row level security;
revoke all on public.interviews from public, anon, authenticated;
grant select, insert, update on public.interviews to authenticated;
create policy "Owners manage interviews" on public.interviews for all to authenticated
using (user_id = (select auth.uid()))
with check (
  user_id = (select auth.uid()) and exists (
    select 1 from public.applications a
    where a.id = interviews.application_id and a.user_id = (select auth.uid())
  )
);
commit;
