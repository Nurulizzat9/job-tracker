begin;

grant update, delete on public.contacts to authenticated;

create policy "Owners update contacts" on public.contacts for update to authenticated
using (user_id = (select auth.uid()))
with check (
  user_id = (select auth.uid())
  and (
    application_id is null
    or exists (
      select 1 from public.applications a
      where a.id = contacts.application_id and a.user_id = (select auth.uid())
    )
  )
);

create policy "Owners delete contacts" on public.contacts for delete to authenticated
using (user_id = (select auth.uid()));

commit;
