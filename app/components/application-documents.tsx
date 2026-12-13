"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { downloadDocument, listDocuments, type DocumentRecord } from "../../lib/documents/library";
import { createClient } from "../../lib/supabase/client";

const button = "rounded-lg border border-stone-300 px-3 py-2 text-sm font-medium hover:bg-stone-50 disabled:opacity-50";

export default function ApplicationDocuments({ applicationId }: { applicationId: string }) {
  const [documents, setDocuments] = useState<DocumentRecord[] | null>(null);
  const [selectedId, setSelectedId] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    listDocuments().then(
      (data) => { if (!cancelled) setDocuments(data); },
      (error: Error) => { if (!cancelled) setError(error.message); },
    );
    return () => { cancelled = true; };
  }, []);

  async function changeLink(documentId: string, shouldAttach: boolean) {
    if (saving || !documentId) return;
    setSaving(true);
    setError("");

    try {
      const links = createClient().from("application_documents");
      const { error } = shouldAttach
        ? await links.insert({ application_id: applicationId, document_id: documentId })
        : await links.delete().eq("application_id", applicationId).eq("document_id", documentId);
      if (error) throw new Error(error.message);
      setDocuments((current) => current?.map((document) => {
        if (document.id !== documentId) return document;
        const remaining = document.application_documents.filter((link) => link.application_id !== applicationId);
        return { ...document, application_documents: shouldAttach ? [...remaining, { application_id: applicationId }] : remaining };
      }) ?? null);
      if (shouldAttach) setSelectedId("");
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not update the document link.");
    } finally {
      setSaving(false);
    }
  }

  async function download(document: DocumentRecord) {
    setError("");
    try {
      await downloadDocument(document);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not download the document.");
    }
  }

  function attach(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void changeLink(selectedId, true);
  }

  const linked = documents?.filter((document) => document.application_documents.some((link) => link.application_id === applicationId)) ?? [];
  const available = documents?.filter((document) => !document.application_documents.some((link) => link.application_id === applicationId)) ?? [];

  return (
    <>
      {linked.length > 0 ? (
        <ul className="space-y-2">
          {linked.map((document) => (
            <li key={document.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-stone-200 px-3 py-2">
              <button type="button" onClick={() => void download(document)} className="min-w-0 break-all text-left text-sm font-medium text-teal-800 hover:underline">
                {document.name}
              </button>
              <button type="button" onClick={() => void changeLink(document.id, false)} disabled={saving}
                className="text-xs text-slate-600 hover:underline disabled:opacity-50" aria-label={`Unlink ${document.name}`}>Unlink</button>
            </li>
          ))}
        </ul>
      ) : documents ? (
        <p className="text-sm text-slate-600">No documents linked.</p>
      ) : !error && <p role="status" className="text-sm text-slate-600">Loading documents…</p>}

      {available.length > 0 ? (
        <form onSubmit={attach} className="mt-3 flex flex-wrap gap-2">
          <select aria-label="Choose a document" value={selectedId} disabled={saving}
            onChange={(event) => setSelectedId(event.target.value)} required className={`w-full min-w-0 flex-1 bg-white ${button}`}>
            <option value="">Choose a document</option>
            {available.map((document) => <option key={document.id} value={document.id}>{document.name}</option>)}
          </select>
          <button type="submit" disabled={saving || !selectedId} className={button}>Attach</button>
        </form>
      ) : documents?.length === 0 && (
        <Link href="/documents" className="mt-3 inline-block text-sm font-medium text-teal-800 hover:underline">Upload a document</Link>
      )}
      {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
    </>
  );
}
