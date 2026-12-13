"use client";

import { useEffect, useState } from "react";
import { createClient } from "../../lib/supabase/client";

type LinkedContact = {
  id: string;
  full_name: string;
  company: string;
  relationship: string | null;
  job_title: string | null;
  email: string | null;
  phone: string | null;
};

export default function ApplicationContacts({ applicationId }: { applicationId: string }) {
  const [contacts, setContacts] = useState<LinkedContact[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const { data, error } = await createClient().from("contacts")
          .select("id,full_name,company,relationship,job_title,email,phone")
          .eq("application_id", applicationId).order("full_name").abortSignal(controller.signal);
        if (error) throw error;
        if (!controller.signal.aborted) setContacts(data ?? []);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }
    void load();
    return () => controller.abort();
  }, [applicationId]);

  if (failed) return <p role="alert" className="text-sm text-red-700">Could not load linked contacts.</p>;
  if (!contacts) return <p role="status" className="text-sm text-slate-600">Loading contacts…</p>;
  if (!contacts.length) return <p className="text-sm text-slate-600">No contact linked.</p>;

  return (
    <ul className="space-y-3">
      {contacts.map((contact) => (
        <li key={contact.id} className="text-sm [overflow-wrap:anywhere]">
          <p className="font-semibold">{contact.full_name}</p>
          <p className="text-slate-600">{[contact.job_title || contact.relationship, contact.company].filter(Boolean).join(" · ")}</p>
          {contact.email && <a className="block text-teal-800 hover:underline" href={`mailto:${contact.email}`}>{contact.email}</a>}
          {contact.phone && <a className="block text-teal-800 hover:underline" href={`tel:${contact.phone}`}>{contact.phone}</a>}
        </li>
      ))}
    </ul>
  );
}
