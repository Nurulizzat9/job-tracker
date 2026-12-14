"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { EyeIcon, MobileMenuIcon, TrashIcon } from "../components/icons";
import { categories, deleteDocument, downloadDocument, getDocumentViewUrl, listDocuments, uploadDocument, type Category, type DocumentRecord } from "../../lib/documents/library";

const card = "rounded-2xl border border-stone-200 bg-white md:border-t-4 md:border-t-teal-700 md:shadow-sm";
const fileButton = "inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-stone-300 focus-visible:outline-2 focus-visible:outline-teal-700 disabled:opacity-50";
const field = "rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm";
const primary = "rounded-xl bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-900 disabled:opacity-50";
const labels: Record<Category, string> = { Resume: "Resumes", "Cover letter": "Cover letters", Portfolio: "Portfolio", Certificate: "Certificates" };
const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });

function formatSize(bytes: number) {
  return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function suggestCategory(filename: string): Category {
  const name = filename.normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ");

  if (/\b(?:cover\s*letter|coverletter|motivation letter)\b/.test(name)) return "Cover letter";
  if (/\b(?:portfolio|case\s*stud(?:y|ies)|work samples?)\b/.test(name)) return "Portfolio";
  if (/\b(?:certificates?|certifications?|diploma|credential)\b/.test(name)) return "Certificate";
  return "Resume";
}

export default function DocumentsPage() {
  const [documents, setDocuments] = useState<DocumentRecord[] | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Category | "All">("All");
  const [category, setCategory] = useState<Category>("Resume");
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [uploadError, setUploadError] = useState("");
  const [fileActionError, setFileActionError] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteMessage, setDeleteMessage] = useState("");
  const [message, setMessage] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    listDocuments().then(
      (records) => { if (!cancelled) setDocuments(records); },
      (error: Error) => { if (!cancelled) setLoadError(error.message); },
    );
    return () => { cancelled = true; };
  }, []);

  function chooseFile(selected: File | null) {
    setFile(selected);
    if (selected) setCategory(suggestCategory(selected.name));
    setUploadError("");
    setMessage("");
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || uploading) return;
    setUploading(true);
    setUploadError("");
    setMessage("");
    try {
      await uploadDocument(file, category);
      setFile(null);
      if (fileInput.current) fileInput.current.value = "";
      setMessage("Document uploaded.");
      try {
        setDocuments(await listDocuments());
        setLoadError("");
      } catch {
        setLoadError("The file was saved. Reload to refresh the list.");
      }
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : "Could not upload the document.");
    } finally {
      setUploading(false);
    }
  }

  async function download(document: DocumentRecord) {
    setFileActionError("");
    try {
      await downloadDocument(document);
    } catch (error) {
      setFileActionError(error instanceof Error ? error.message : "Could not download the document.");
    }
  }

  async function view(document: DocumentRecord) {
    setFileActionError("");
    const tab = window.open("about:blank", "_blank");
    if (!tab) {
      setFileActionError("Allow pop-ups for this site to view the document.");
      return;
    }

    tab.opener = null;
    try {
      tab.location.replace(await getDocumentViewUrl(document));
    } catch (error) {
      tab.close();
      setFileActionError(error instanceof Error ? error.message : "Could not open the document.");
    }
  }

  async function remove(document: DocumentRecord) {
    if (deletingId) return;
    if (!window.confirm(`Delete "${document.name}" permanently? It will also be removed from any linked applications.`)) return;

    setDeletingId(document.id);
    setFileActionError("");
    setDeleteMessage("");
    try {
      await deleteDocument(document.id);
      setDocuments((current) => current?.filter((item) => item.id !== document.id) ?? null);
      setDeleteMessage("Document deleted.");
    } catch (error) {
      setFileActionError(error instanceof Error ? error.message : "Could not delete the document.");
    } finally {
      setDeletingId(null);
    }
  }

  const records = documents ?? [];
  const query = search.trim().toLowerCase();
  const visible = records.filter((document) => (filter === "All" || filter === document.category) && document.name.toLowerCase().includes(query));

  return (
    <main className="w-full min-w-0 flex-1 bg-stone-100 text-slate-900 [color-scheme:light]">
      <div className="mx-auto max-w-7xl px-5 py-8 sm:px-8">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-4xl font-semibold tracking-tight">Documents</h1>
            <p className="mt-2 text-sm text-slate-600">Resumes, cover letters, portfolios and certificates in one place.</p>
          </div>
        </header>

        <dl className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {categories.map((item) => (
            <div key={item} className={`${card} p-4 sm:p-5`}>
              <span className="mb-2 hidden size-9 place-items-center rounded-xl bg-teal-50 text-teal-800 md:grid">
                <MobileMenuIcon name="documents" />
              </span>
              <dt className="text-sm font-medium text-slate-600">{labels[item]}</dt>
              <dd className="mt-1 text-3xl font-semibold tabular-nums md:font-bold md:text-teal-950">{documents ? records.filter((document) => document.category === item).length : "—"}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-6 grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_19rem]">
          <section aria-labelledby="files-title" className={`${card} min-w-0 p-4 sm:p-5`}>
            <header className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="hidden size-10 place-items-center rounded-xl bg-teal-50 text-teal-800 md:grid"><MobileMenuIcon name="documents" /></span>
                <h2 id="files-title" className="text-lg font-semibold">All files</h2>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input type="search" aria-label="Search files" placeholder="Search files" value={search}
                  onChange={(event) => setSearch(event.target.value)} className={`w-full sm:w-44 ${field}`} />
                <div role="group" aria-label="Filter by document type" className="flex flex-wrap gap-2 md:gap-1 md:rounded-xl md:bg-teal-50 md:p-1">
                  {([
                    { value: "All", label: "All" },
                    { value: "Resume", label: "Resumes" },
                    { value: "Cover letter", label: "Letters" },
                  ] as const).map(({ value, label }) => (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={filter === value}
                      onClick={() => setFilter(value)}
                      className={`rounded-xl border px-3 py-2.5 text-sm font-medium md:rounded-lg md:border-transparent md:py-2 focus-visible:outline-2 focus-visible:outline-teal-700 ${
                        filter === value
                          ? "border-slate-900 bg-slate-900 text-white md:bg-teal-800"
                          : "border-stone-300 bg-white text-slate-900 hover:bg-stone-50 md:bg-transparent md:hover:bg-white"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </header>
            {fileActionError && <p role="alert" className="mt-4 text-sm text-red-700">{fileActionError}</p>}
            {deleteMessage && <p role="status" className="mt-4 text-sm text-teal-800">{deleteMessage}</p>}
            {loadError ? (
              <p role="alert" className="mt-4 text-sm text-red-700">Could not load documents. {loadError}</p>
            ) : !documents ? (
              <p role="status" className="mt-4 text-sm text-slate-600">Loading documents…</p>
            ) : !visible.length ? (
              <p className="mt-4 rounded-xl border border-dashed border-stone-300 p-5 text-sm text-slate-600">
                {records.length ? "No files match your search or filter." : "No documents yet. Upload a file to get started."}
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto rounded-xl border border-stone-200">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <caption className="sr-only">Uploaded documents</caption>
                  <thead className="bg-stone-50 text-xs uppercase text-slate-600 md:bg-teal-50 md:text-teal-900">
                    <tr>{["Name", "Type", "Used in", "Updated", "Size", "Action"].map((heading) => (
                      <th key={heading} scope="col" className="px-3 py-3">{heading}</th>
                    ))}</tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200">
                    {visible.map((document) => {
                      const pdf = document.name.toLowerCase().endsWith(".pdf");
                      const usedIn = document.application_documents.length;
                      return (
                        <tr key={document.id} className="hover:bg-stone-50 md:hover:bg-teal-50/50">
                          <th scope="row" className="px-3 py-3 font-medium">
                            <button type="button" onClick={() => void download(document)} aria-label={`Download ${document.name}`}
                              className="flex items-center gap-2.5 text-left hover:text-teal-800 hover:underline">
                              <span aria-hidden="true" className={`flex size-9 shrink-0 items-center justify-center rounded-lg text-[10px] font-semibold ${pdf ? "bg-red-100 text-red-800" : "bg-blue-100 text-blue-800"}`}>{pdf ? "PDF" : "DOC"}</span>
                              <span className="break-all">{document.name}</span>
                            </button>
                          </th>
                          <td className="whitespace-nowrap px-3 py-3">
                            <span className="rounded-full bg-stone-100 px-2.5 py-1 text-xs font-medium">{document.category}</span>
                          </td>
                          <td className="px-3 py-3">{usedIn} {usedIn === 1 ? "application" : "applications"}</td>
                          <td className="whitespace-nowrap px-3 py-3"><time dateTime={document.created_at}>{date.format(new Date(document.created_at))}</time></td>
                          <td className="whitespace-nowrap px-3 py-3">{formatSize(document.size_bytes)}</td>
                          <td className="px-3 py-3">
                            <div className="flex items-center gap-1.5">
                              <button type="button" onClick={() => void view(document)} disabled={deletingId === document.id}
                                aria-label={`View ${document.name}`} title="View"
                                className={`${fileButton} text-slate-700 hover:bg-teal-50 hover:text-teal-800 md:border-teal-900/15 md:bg-teal-50 md:text-teal-800 md:hover:bg-teal-100`}>
                                <EyeIcon />
                              </button>
                              <button type="button" onClick={() => void download(document)} disabled={deletingId === document.id}
                                aria-label={`Download file ${document.name}`} title="Download"
                                className={`${fileButton} hidden border-teal-900/15 bg-teal-50 text-teal-800 hover:bg-teal-100 md:inline-flex`}>
                                <MobileMenuIcon name="download" />
                              </button>
                              <button type="button" onClick={() => void remove(document)} disabled={deletingId !== null}
                                aria-label={`Delete ${document.name}`} title="Delete"
                                className={`${fileButton} text-red-700 hover:bg-red-50 md:border-red-100 md:bg-red-50 md:hover:bg-red-100`}>
                                <TrashIcon />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section aria-labelledby="upload-title" className={`${card} p-5`}>
            <h2 id="upload-title" className="text-lg font-semibold">Add a file</h2>
            <form onSubmit={save} className="mt-4 space-y-4">
              <div
                onDragOver={(event) => { event.preventDefault(); if (!uploading) setDragging(true); }}
                onDragLeave={() => setDragging(false)}
                onDrop={(event) => { event.preventDefault(); setDragging(false); if (!uploading) chooseFile(event.dataTransfer.files[0] ?? null); }}
                className={`rounded-xl border-2 border-dashed px-3 py-8 text-center ${dragging ? "border-teal-700 bg-teal-50" : "border-stone-300 md:border-teal-900/20 md:bg-teal-50/50"}`}
              >
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="mx-auto mb-3 size-7 text-teal-800">
                  <path d="M12 16V3m-5 5 5-5 5 5M4 20h16" />
                </svg>
                <p className="text-sm font-medium">Drag a file here</p>
                <p className="mt-2 text-xs text-slate-600">PDF or Word, up to 10 MB</p>
                <input ref={fileInput} type="file" accept=".pdf,.doc,.docx" hidden onChange={(event) => chooseFile(event.target.files?.[0] ?? null)} />
                <button type="button" disabled={uploading} onClick={() => fileInput.current?.click()} className={`mt-3 ${field} hover:bg-stone-50`}>Browse files</button>
              </div>
              {file && (
                <>
                  <div className="flex min-w-0 items-center gap-3 rounded-xl border border-stone-200 bg-stone-50 p-3">
                    {file.name.toLowerCase().endsWith(".pdf") ? (
                      <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-red-100 text-[10px] font-semibold text-red-800">PDF</span>
                    ) : (
                      <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-blue-100 text-[10px] font-semibold text-blue-800">DOC</span>
                    )}
                    <div className="min-w-0">
                      <p className="break-words text-sm font-medium">{file.name}</p>
                      <p className="text-xs text-slate-600">{formatSize(file.size)}</p>
                    </div>
                  </div>
                  <label className="grid gap-1.5 text-sm font-medium">
                    Document type
                    <select value={category} disabled={uploading} aria-describedby="document-type-hint" onChange={(event) => setCategory(event.target.value as Category)} className={field}>
                      {categories.map((item) => <option key={item}>{item}</option>)}
                    </select>
                  </label>
                  <p id="document-type-hint" className="text-sm text-slate-600">
                    The type is suggested from the file name. Change it if needed.
                  </p>
                  <button type="submit" disabled={uploading} className={`w-full text-left ${primary} md:text-center`}>{uploading ? "Uploading…" : "Upload"}</button>
                </>
              )}
              {message && <p role="status" className="text-sm text-teal-800">{message}</p>}
              {uploadError && <p role="alert" className="text-sm text-red-700">{uploadError}</p>}
            </form>
          </section>
        </div>
      </div>
    </main>
  );
}
