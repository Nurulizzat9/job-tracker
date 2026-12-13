begin;

grant delete on public.documents to authenticated;
create policy "Owners delete documents" on public.documents for delete to authenticated
using (user_id = (select auth.uid()));

create policy "Owners remove document files" on storage.objects for delete to authenticated
using (bucket_id = 'job-documents' and (storage.foldername(name))[1] = (select auth.uid())::text);

commit;
