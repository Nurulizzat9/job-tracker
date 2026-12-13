begin;
grant delete on public.applications to authenticated;
create policy "Owners delete applications" on public.applications for delete to authenticated
using (user_id = (select auth.uid()));
commit;
