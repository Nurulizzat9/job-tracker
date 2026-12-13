begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'job-documents', 'job-documents', false, 10485760,
  array['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']
);

create table public.documents (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users(id),
  name text not null check (btrim(name) <> ''),
  category text not null check (category in ('Resume', 'Cover letter', 'Portfolio', 'Certificate')),
  storage_path text not null unique,
  size_bytes integer not null check (size_bytes between 1 and 10485760),
  created_at timestamptz not null default now(),
  check (split_part(storage_path, '/', 1) = user_id::text)
);

create table public.application_documents (
  application_id uuid not null references public.applications(id) on delete cascade,
  document_id uuid not null references public.documents(id) on delete cascade,
  primary key (application_id, document_id)
);

create index documents_user_id_idx on public.documents(user_id);
create index application_documents_document_id_idx on public.application_documents(document_id);

alter table public.documents enable row level security;
alter table public.application_documents enable row level security;
revoke all on public.documents, public.application_documents from public, anon, authenticated;
grant select, insert on public.documents to authenticated;
grant select, insert, delete on public.application_documents to authenticated;

create policy "Owners read documents" on public.documents for select to authenticated
using (user_id = (select auth.uid()));
create policy "Owners register documents" on public.documents for insert to authenticated
with check (user_id = (select auth.uid()));

create policy "Owners manage document links" on public.application_documents for all to authenticated
using (
  exists (select 1 from public.applications a where a.id = application_id and a.user_id = (select auth.uid()))
  and exists (select 1 from public.documents d where d.id = document_id and d.user_id = (select auth.uid()))
)
with check (
  exists (select 1 from public.applications a where a.id = application_id and a.user_id = (select auth.uid()))
  and exists (select 1 from public.documents d where d.id = document_id and d.user_id = (select auth.uid()))
);

create policy "Owners read document files" on storage.objects for select to authenticated
using (bucket_id = 'job-documents' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Owners upload document files" on storage.objects for insert to authenticated
with check (bucket_id = 'job-documents' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Owners remove unregistered document uploads" on storage.objects for delete to authenticated
using (
  bucket_id = 'job-documents' and (storage.foldername(name))[1] = (select auth.uid())::text
  and not exists (select 1 from public.documents d where d.storage_path = objects.name)
);

commit;
