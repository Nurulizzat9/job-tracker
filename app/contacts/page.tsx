"use client";

import Link from "next/link";
import { PencilIcon, TrashIcon } from "../components/icons";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { createClient } from "../../lib/supabase/client";

const filters = [
    { value: "All", label: "All" },
    { value: "Recruiter", label: "Recruiters" },
    { value: "Hiring manager", label: "Hiring managers" },
    { value: "Referral", label: "Referrals" },
    { value: "HR", label: "HR" },
] as const;

const relationshipColors: Record<string, string> = {
    Recruiter: "bg-teal-100 text-teal-900",
    "Hiring manager": "bg-amber-100 text-amber-900",
    Referral: "bg-indigo-100 text-indigo-900",
    HR: "bg-rose-100 text-rose-900",
};

type Contact = {
    id: string;
    full_name: string;
    company: string;
    relationship: string | null;
    email: string | null;
    job_title: string | null;
    phone: string | null;
    notes: string | null;
    application_id: string | null;
    last_contact_date: string | null;
    follow_up_date: string | null;
    application: { title: string } | null;
};

const dateFormat = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
});

function formatDate(date: string | null) {
    return date ? dateFormat.format(new Date(`${date}T00:00:00Z`)) : "Not set";
}

const contactInput =
    "w-full min-w-0 rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm font-normal focus-visible:outline-2 focus-visible:outline-teal-700";
const contactButton =
    "rounded-xl bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-900 disabled:opacity-60";

export default function ContactsPage() {
    const [today, setToday] = useState("");
    const [contacts, setContacts] = useState<Contact[] | null>(null);
    const [loadError, setLoadError] = useState("");
    const [search, setSearch] = useState("");
    const [filter, setFilter] = useState<(typeof filters)[number]["value"]>("All");

    const dialogRef = useRef<HTMLDialogElement>(null);
    const [applicationOptions, setApplicationOptions] = useState<
        { id: string; title: string; company: string }[]
    >([]);
    const [isLoadingOptions, setIsLoadingOptions] = useState(false);
    const [optionsError, setOptionsError] = useState("");
    const [saveError, setSaveError] = useState("");
    const [actionError, setActionError] = useState("");
    const [editing, setEditing] = useState<Contact | null>(null);
    const [formKey, setFormKey] = useState(0);
    const [linkedApplicationId, setLinkedApplicationId] = useState("");
    const [deletingId, setDeletingId] = useState<string | null>(null);
    const [isSaving, setIsSaving] = useState(false);
    const [reloadKey, setReloadKey] = useState(0);

    useEffect(() => {
        let cancelled = false;

        async function loadContacts() {
            try {
                const { data, error } = await createClient()
                    .from("contacts")
                    .select(
                        "id, full_name, company, relationship, email, job_title, phone, notes, application_id, last_contact_date, follow_up_date, application:applications(title)",
                    )
                    .order("full_name")
                    .overrideTypes<Contact[], { merge: false }>();

                if (error) throw new Error(error.message);
                if (!cancelled) {
                    setToday(new Intl.DateTimeFormat("sv-SE").format(new Date()));
                    setContacts(data ?? []);
                }
            } catch (error) {
                if (!cancelled) {
                    setLoadError(error instanceof Error ? error.message : "Could not load contacts.");
                }
            }
        }

        void loadContacts();
        return () => { cancelled = true; };
    }, [reloadKey]);

    async function openContactForm(contact: Contact | null = null) {
        setEditing(contact);
        setLinkedApplicationId(contact?.application_id ?? "");
        setFormKey((key) => key + 1);
        setSaveError("");
        setOptionsError("");
        dialogRef.current?.showModal();
        setIsLoadingOptions(true);

        try {
            const { data, error } = await createClient()
                .from("applications")
                .select("id, title, company")
                .order("title");
            if (error) throw new Error(error.message);
            setApplicationOptions(data ?? []);
        } catch {
            setApplicationOptions([]);
            setOptionsError("Could not load applications. You can still save this contact.");
        } finally {
            setIsLoadingOptions(false);
        }
    }

    async function saveContact(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (isSaving) return;

        const form = event.currentTarget;
        const fields = new FormData(form);
        const read = (name: string) => String(fields.get(name) ?? "").trim();
        const fullName = read("full_name");
        const company = read("company");

        if (!fullName || !company) {
            setSaveError("Enter a name and company.");
            return;
        }

        setIsSaving(true);
        setSaveError("");
        try {
            const values = {
                full_name: fullName,
                company,
                relationship: read("relationship") || null,
                job_title: read("job_title") || null,
                email: read("email") || null,
                phone: read("phone") || null,
                application_id: linkedApplicationId || null,
                last_contact_date: read("last_contact_date") || null,
                follow_up_date: read("follow_up_date") || null,
                notes: read("notes") || null,
            };
            const contactsTable = createClient().from("contacts");
            const { error } = editing
                ? await contactsTable.update(values).eq("id", editing.id).select("id").single()
                : await contactsTable.insert(values);
            if (error) throw new Error(error.message);

            form.reset();
            dialogRef.current?.close();
            if (!editing) {
                setSearch("");
                setFilter("All");
            }
            setLoadError("");
            setReloadKey((value) => value + 1);
        } catch (error) {
            setSaveError(error instanceof Error ? error.message : "Could not save contact.");
        } finally {
            setIsSaving(false);
        }
    }

    async function deleteContact(contact: Contact) {
        if (deletingId || !window.confirm(`Delete "${contact.full_name}" permanently?`)) return;

        setDeletingId(contact.id);
        setActionError("");
        try {
            const { error } = await createClient().from("contacts")
                .delete().eq("id", contact.id).select("id").single();
            if (error) throw new Error(error.message);
            setContacts((current) => current?.filter((item) => item.id !== contact.id) ?? null);
            setReloadKey((value) => value + 1);
        } catch (error) {
            setActionError(error instanceof Error ? error.message : "Could not delete contact.");
        } finally {
            setDeletingId(null);
        }
    }

    const records = contacts ?? [];
    const dueCount = records.filter((contact) => contact.follow_up_date && contact.follow_up_date <= today).length;
    const companyCount = new Set(records.map((contact) => contact.company.toLowerCase())).size;
    const query = search.trim().toLowerCase();
    const visible = records.filter((contact) =>
        (filter === "All" || contact.relationship === filter) &&
        (contact.full_name.toLowerCase().includes(query) ||
            contact.company.toLowerCase().includes(query)),
    );

    return (
        <main className="w-full min-w-0 flex-1 bg-[#f5f4f1] text-slate-900 md:bg-stone-100">
            <div className="mx-auto max-w-7xl px-4 py-5 md:px-8 md:py-8">
                <header className="flex items-center justify-between gap-3">
                    <div>
                        <h1 className="text-[26px] font-bold leading-tight tracking-tight md:text-4xl md:font-semibold">Contacts</h1>
                        {contacts && (
                            <p className="mt-2 text-sm text-slate-600">
                                {records.length} {records.length === 1 ? "person" : "people"}
                                <span className="md:hidden"> · {dueCount} {dueCount === 1 ? "follow-up" : "follow-ups"} due</span>
                                <span className="hidden md:inline"> across {companyCount} {companyCount === 1 ? "company" : "companies"}</span>
                            </p>
                        )}
                    </div>
                    <button type="button" onClick={() => void openContactForm()} aria-label="Add contact" className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#106d65] text-white hover:bg-teal-900 disabled:opacity-60 md:h-auto md:w-auto md:bg-teal-800 md:px-4 md:py-2.5 md:text-sm md:font-semibold">
                        <span aria-hidden="true" className="text-2xl font-normal leading-none md:hidden">+</span>
                        <span className="hidden md:inline">+ Add contact</span>
                    </button>
                </header>

                <div className="mt-4 flex min-w-0 flex-col gap-2 md:mt-6 md:flex-row md:flex-wrap md:items-center md:gap-3 md:rounded-2xl md:border md:border-stone-200 md:border-t-4 md:border-t-teal-700 md:bg-white md:p-4 md:shadow-sm">
                    <input
                        type="search"
                        aria-label="Search name or company"
                        placeholder="Search name or company"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        className="w-full rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-base focus-visible:outline-2 focus-visible:outline-teal-700 md:w-64 md:text-sm"
                    />

                    <div role="group" aria-label="Filter contacts by relationship" className="flex min-w-0 gap-2 overflow-x-auto py-1 md:flex-wrap md:gap-1 md:overflow-visible md:rounded-xl md:bg-teal-50 md:p-1">
                        {filters.map(({ value, label }) => (
                            <button
                                key={value}
                                type="button"
                                aria-pressed={filter === value}
                                onClick={() => setFilter(value)}
                                className={`shrink-0 whitespace-nowrap rounded-full border px-3 py-2.5 text-sm font-medium md:rounded-lg md:border-transparent md:py-2 ${filter === value
                                    ? "border-slate-900 bg-slate-900 text-white md:bg-teal-800"
                                    : "border-stone-300 bg-white hover:bg-stone-50 md:bg-transparent md:hover:bg-white"
                                    }`}
                            >
                                {label} {value === "All"
                                    ? records.length
                                    : records.filter((contact) => contact.relationship === value).length}
                            </button>
                        ))}
                    </div>
                </div>

                {actionError && <p role="alert" className="mt-4 text-sm text-red-700">{actionError}</p>}
                {loadError ? (
                    <p role="alert" className="mt-6 text-sm text-red-700">{loadError}</p>
                ) : !contacts ? (
                    <p role="status" className="mt-6 text-sm text-slate-600">Loading contacts…</p>
                ) : !visible.length ? (
                    <p className="mt-6 text-sm text-slate-600">
                        {records.length ? "No contacts match your search or filter." : "No contacts yet."}
                    </p>
                ) : (
                    <ul className="mt-3 divide-y divide-stone-100 overflow-hidden rounded-2xl border border-[#dfddd7] bg-white md:mt-6 md:grid md:grid-cols-2 md:gap-4 md:divide-y-0 md:overflow-visible md:rounded-none md:border-0 md:bg-transparent lg:grid-cols-3">
                        {visible.map((contact) => {
                            const initials = contact.full_name.trim().split(/\s+/).slice(0, 2)
                                .map((word) => word[0]).join("").toUpperCase();
                            const color = relationshipColors[contact.relationship ?? ""] ??
                                "bg-stone-100 text-stone-700";

                            const due = contact.follow_up_date && contact.follow_up_date <= today;

                            return (
                                <li key={contact.id} className="min-w-0 md:rounded-2xl md:border md:border-stone-200 md:border-t-4 md:border-t-teal-700 md:bg-white md:p-5 md:shadow-sm">
                                    <details className="md:hidden">
                                        <summary className="flex min-h-[68px] cursor-pointer list-none items-center gap-3 px-4 py-2.5 [&::-webkit-details-marker]:hidden">
                                            <span aria-hidden="true" className={`grid size-11 shrink-0 place-items-center rounded-full text-sm font-semibold ${color}`}>{initials}</span>
                                            <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                                                <span className="block text-sm font-semibold">{contact.full_name}</span>
                                                <span className="block text-sm text-slate-600">{contact.company}{contact.relationship && ` · ${contact.relationship}`}</span>
                                            </span>
                                            <span className={`shrink-0 text-xs ${due ? "rounded-full bg-amber-100 px-2.5 py-1 font-medium text-amber-900" : "text-slate-600"}`}>
                                                <span className={due ? "" : "sr-only"}>{due ? "Follow up " : "Follow up: "}</span>
                                                {formatDate(contact.follow_up_date)}
                                            </span>
                                        </summary>
                                        <div className="space-y-2 px-4 pb-3 pl-[4.5rem] text-sm">
                                            <p className="text-slate-600">Last contact: {formatDate(contact.last_contact_date)}</p>
                                            {contact.application && contact.application_id && <Link href={`/applications/${contact.application_id}`} className="block text-teal-800 underline">{contact.application.title}</Link>}
                                            {contact.email && <a href={`mailto:${contact.email}`} className="block break-all text-teal-800 underline">{contact.email}</a>}
                                            <div className="flex flex-wrap gap-2">
                                                <button type="button" onClick={() => void openContactForm(contact)} disabled={deletingId === contact.id} className="min-h-10 rounded-lg border border-stone-300 px-3">Edit</button>
                                                <button type="button" onClick={() => void deleteContact(contact)} disabled={deletingId !== null} className="min-h-10 rounded-lg border border-red-200 px-3 text-red-700">Delete</button>
                                            </div>
                                        </div>
                                    </details>
                                    <div className="hidden md:block">
                                    <div className="flex flex-wrap items-start gap-3">
                                        <span aria-hidden="true" className={`grid size-12 shrink-0 place-items-center rounded-full text-sm font-semibold ${color}`}>
                                            {initials}
                                        </span>
                                        <div className="min-w-20 flex-1 self-center">
                                            <h2 className="break-words font-semibold">{contact.full_name}</h2>
                                            <p className="break-words text-sm text-slate-600">{contact.company}</p>
                                        </div>
                                        <div className="ml-auto flex shrink-0 gap-1">
                                            <button
                                                type="button"
                                                onClick={() => void openContactForm(contact)}
                                                disabled={deletingId === contact.id}
                                                aria-label={`Edit ${contact.full_name}`}
                                                title="Edit contact"
                                                className="grid size-9 place-items-center rounded-lg border border-teal-900/10 bg-teal-50 text-teal-800 hover:bg-teal-100 disabled:opacity-50"
                                            >
                                                <PencilIcon />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => void deleteContact(contact)}
                                                disabled={deletingId !== null}
                                                aria-label={`Delete ${contact.full_name}`}
                                                title="Delete contact"
                                                className="grid size-9 place-items-center rounded-lg border border-red-100 bg-red-50 text-red-700 hover:bg-red-100 disabled:opacity-50"
                                            >
                                                <TrashIcon />
                                            </button>
                                        </div>
                                    </div>

                                    {contact.relationship && (
                                        <span className={`mt-4 inline-block rounded-full px-2.5 py-1 text-xs font-medium ${color}`}>
                                            {contact.relationship}
                                        </span>
                                    )}

                                    <dl className="mt-4 space-y-2 rounded-xl border border-teal-900/10 bg-teal-50/50 p-3 text-sm">
                                        <div className="flex justify-between gap-3">
                                            <dt className="shrink-0 text-slate-600">For</dt>
                                            <dd className="min-w-0 break-words text-right">
                                                {contact.application && contact.application_id ? (
                                                    <Link href={`/applications/${contact.application_id}`} className="text-teal-800 hover:underline">
                                                        {contact.application.title}
                                                    </Link>
                                                ) : "—"}
                                            </dd>
                                        </div>
                                        <div className="flex justify-between gap-3">
                                            <dt className="text-slate-600">Last contact</dt>
                                            <dd>{formatDate(contact.last_contact_date)}</dd>
                                        </div>
                                        <div className="flex justify-between gap-3">
                                            <dt className="text-slate-600">Follow up</dt>
                                            <dd className={due ? "rounded-full bg-amber-100 px-2 font-medium text-amber-900" : ""}>{formatDate(contact.follow_up_date)}</dd>
                                        </div>
                                    </dl>

                                    {contact.email && (
                                        <a href={`mailto:${contact.email}`} className="mt-5 inline-block break-all text-sm font-medium text-teal-800 hover:underline">
                                            {contact.email}
                                        </a>
                                    )}
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                )}
            </div>
            <dialog
                ref={dialogRef}
                aria-labelledby="add-contact-title"
                onCancel={(event) => { if (isSaving) event.preventDefault(); }}
                className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-dvh w-full max-w-[29rem] overflow-y-auto bg-white p-6 text-slate-900 shadow-xl backdrop:bg-black/40 [color-scheme:light]"
            >
                <header className="flex items-start justify-between gap-4">
                    <div>
                        <h2 id="add-contact-title" className="text-2xl font-semibold">{editing ? "Edit contact" : "Add contact"}</h2>
                        <p className="mt-1 text-sm text-slate-600">Only name and company are required.</p>
                    </div>
                    <button
                        type="button"
                        aria-label="Close contact form"
                        disabled={isSaving}
                        onClick={() => dialogRef.current?.close()}
                        className="grid size-10 shrink-0 place-items-center rounded-xl border border-stone-300 hover:bg-stone-50"
                    >
                        ×
                    </button>
                </header>

                <form key={formKey} onSubmit={saveContact} className="mt-5 space-y-4 text-sm">
                    <label className="grid gap-1.5 font-medium">
                        Full name (required)
                        <input name="full_name" defaultValue={editing?.full_name ?? ""} placeholder="e.g. Daniel Lim" required className={contactInput} />
                    </label>
                    <label className="grid gap-1.5 font-medium">
                        Company (required)
                        <input name="company" defaultValue={editing?.company ?? ""} placeholder="e.g. Kopi Labs" required className={contactInput} />
                    </label>
                    <label className="grid gap-1.5 font-medium">
                        Relationship
                        <select name="relationship" defaultValue={editing?.relationship ?? ""} className={contactInput}>
                            <option value="">Not set</option>
                            {["Recruiter", "Hiring manager", "Referral", "HR", "Other"].map((role) => (
                                <option key={role} value={role}>{role}</option>
                            ))}
                        </select>
                    </label>
                    <label className="grid gap-1.5 font-medium">
                        Their job title
                        <input name="job_title" defaultValue={editing?.job_title ?? ""} placeholder="e.g. Talent partner" className={contactInput} />
                    </label>
                    <label className="grid gap-1.5 font-medium">
                        Email
                        <input name="email" defaultValue={editing?.email ?? ""} type="email" placeholder="name@company.com" className={contactInput} />
                    </label>
                    <label className="grid gap-1.5 font-medium">
                        Phone
                        <input name="phone" defaultValue={editing?.phone ?? ""} type="tel" placeholder="e.g. 012-345 6789" className={contactInput} />
                    </label>
                    <label className="grid gap-1.5 font-medium">
                        Linked application
                        <select
                            name="application_id"
                            value={linkedApplicationId}
                            onChange={(event) => setLinkedApplicationId(event.target.value)}
                            disabled={isLoadingOptions}
                            className={contactInput}
                        >
                            <option value="">{isLoadingOptions ? "Loading applications…" : "None"}</option>
                            {editing?.application_id && !applicationOptions.some((application) => application.id === editing.application_id) && (
                                <option value={editing.application_id}>{editing.application?.title ?? "Current application"}</option>
                            )}
                            {applicationOptions.map((application) => (
                                <option key={application.id} value={application.id}>
                                    {application.title} — {application.company}
                                </option>
                            ))}
                        </select>
                    </label>
                    {optionsError && <p role="status" className="text-slate-600">{optionsError}</p>}

                    <div className="grid gap-3 sm:grid-cols-2">
                        <label className="grid gap-1.5 font-medium">
                            Last contact
                            <input name="last_contact_date" defaultValue={editing?.last_contact_date ?? ""} type="date" className={contactInput} />
                        </label>
                        <label className="grid gap-1.5 font-medium">
                            Follow up on
                            <input name="follow_up_date" defaultValue={editing?.follow_up_date ?? ""} type="date" className={contactInput} />
                        </label>
                    </div>

                    <label className="grid gap-1.5 font-medium">
                        Notes
                        <textarea
                            name="notes"
                            defaultValue={editing?.notes ?? ""}
                            rows={3}
                            placeholder="How you met, what they said, anything to remember"
                            className={contactInput}
                        />
                    </label>
                    {saveError && <p role="alert" className="text-red-700">{saveError}</p>}

                    <footer className="flex justify-end gap-2 border-t border-stone-200 pt-4">
                        <button
                            type="button"
                            disabled={isSaving}
                            onClick={() => dialogRef.current?.close()}
                            className="rounded-xl border border-stone-300 px-4 py-2.5 font-medium hover:bg-stone-50"
                        >
                            Cancel
                        </button>
                        <button type="submit" disabled={isSaving} className={contactButton}>
                            {isSaving ? "Saving…" : editing ? "Save changes" : "Save contact"}
                        </button>
                    </footer>
                </form>
            </dialog>
        </main>
    );
}