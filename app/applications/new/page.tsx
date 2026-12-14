"use client";

import Link from "next/link";
import { defaultSources, useApplicationSources } from "../../components/application-sources";
import { usePipelineStages } from "../../components/pipeline-stages";
import { Field, FormSection, inputClass, Options } from "../../components/application-form";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { createClient } from "../../../lib/supabase/client";

type Attachment = { id: string; name: string; category: string };
type ContactOption = { id: string; full_name: string; company: string };

export default function AddApplicationPage() {
  const sources = useApplicationSources() ?? defaultSources;
  const stages = usePipelineStages();
  const defaultStage = stages.find((stage) => stage.value === "Disimpan")?.value
    ?? stages.find((stage) => stage.value !== "Ditolak")?.value
    ?? "";
  const router = useRouter();
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [attachments, setAttachments] = useState<Attachment[] | null>(null);
  const [contacts, setContacts] = useState<ContactOption[] | null>(null);
  const [attachmentError, setAttachmentError] = useState(false);
  const [contactError, setContactError] = useState(false);
  const [contactChoice, setContactChoice] = useState("");
  const [savedApplicationId, setSavedApplicationId] = useState("");
  const applicationId = useRef<string | null>(null);
  const newContactId = useRef<string | null>(null);
  const retrySave = useRef<(() => Promise<void>) | null>(null);
  const saving = useRef(false);

  useEffect(() => {
    const controller = new AbortController();

    async function loadOptions() {
      try {
        const supabase = createClient();
        const [documents, people] = await Promise.allSettled([
          supabase.from("documents").select("id,name,category").in("category", ["Resume", "Cover letter"]).order("name").abortSignal(controller.signal),
          supabase.from("contacts").select("id,full_name,company").is("application_id", null).order("full_name").abortSignal(controller.signal),
        ]);
        if (controller.signal.aborted) return;
        if (documents.status === "fulfilled" && !documents.value.error) setAttachments(documents.value.data ?? []);
        else setAttachmentError(true);
        if (people.status === "fulfilled" && !people.value.error) setContacts(people.value.data ?? []);
        else setContactError(true);
      } catch {
        if (controller.signal.aborted) return;
        setAttachmentError(true);
        setContactError(true);
      }
    }

    void loadOptions();
    return () => controller.abort();
  }, []);


  async function saveApplication(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving.current) return;
    if (retrySave.current) {
      await runSave(retrySave.current);
      return;
    }

    setError("");

    const fields = new FormData(event.currentTarget);
    const read = (name: string) => String(fields.get(name) ?? "").trim();

    const title = read("title");
    const company = read("company");

    if (!title || !company) {
      setError("Enter a job title and company.");
      return;
    }

    const salaryFrom = read("salaryFrom");
    const salaryTo = read("salaryTo");

    if (salaryFrom && salaryTo && Number(salaryFrom) > Number(salaryTo)) {
      setError("The minimum salary must be less than or equal to the maximum salary.");
      return;
    }

    const application = {
      title,
      company,
      location: read("location") || null,
      work_type: read("workType") || null,
      job_url: read("jobUrl") || null,
      employment_type: read("employmentType") || null,
      experience_level: read("experienceLevel") || null,
      salary_from: salaryFrom === "" ? null : Number(salaryFrom),
      salary_to: salaryTo === "" ? null : Number(salaryTo),
      requirements: read("requirements") || null,
      description: read("description") || null,
      status: read("status") || defaultStage,
      source: read("source") || null,
      applied_date: read("appliedDate") || null,
      next_step: read("nextStep") || null,
      follow_up_date: read("followUpDate") || null,
      notes: read("notes") || null,
    };

    const documentIds = fields.getAll("attachmentId").map(String);
    const contactName = read("contactName");
    if (contactChoice === "new" && !contactName) {
      setError("Enter the new contact’s full name.");
      return;
    }

    const newContact = contactChoice === "new" ? {
      full_name: contactName,
      company: read("contactCompany") || company,
      relationship: read("contactRelationship") || null,
      job_title: read("contactJobTitle") || null,
      email: read("contactEmail") || null,
      phone: read("contactPhone") || null,
    } : null;

    await runSave(async () => {
      const supabase = createClient();
      const id = applicationId.current ??= crypto.randomUUID();
      if (!savedApplicationId) {
        const { error: insertError } = await supabase.from("applications")
          .upsert({ ...application, id }, { onConflict: "id", ignoreDuplicates: true });
        if (insertError) throw new Error(`Could not save the application. ${insertError.message}`);
        setSavedApplicationId(id);
      }

      // Preserve the submitted selection if saving related records needs a retry.
      retrySave.current = async () => {
        if (documentIds.length) {
          const { error: linkError } = await supabase.from("application_documents")
            .upsert(documentIds.map((documentId) => ({ application_id: id, document_id: documentId })), {
              onConflict: "application_id,document_id",
              ignoreDuplicates: true,
            });
          if (linkError) throw new Error(`Could not link the attachments. ${linkError.message}`);
        }

        if (newContact) {
          const contactId = newContactId.current ??= crypto.randomUUID();
          const { error: insertContactError } = await supabase.from("contacts")
            .upsert({ ...newContact, id: contactId, application_id: id }, { onConflict: "id", ignoreDuplicates: true });
          if (insertContactError) throw new Error(`Could not create the contact. ${insertContactError.message}`);
        } else if (contactChoice) {
          const { data, error: linkContactError } = await supabase.from("contacts")
            .update({ application_id: id }).eq("id", contactChoice)
            .or(`application_id.is.null,application_id.eq.${id}`).select("id").maybeSingle();
          if (linkContactError) throw new Error(`Could not link the contact. ${linkContactError.message}`);
          if (!data) throw new Error("This contact is no longer available to link. Its existing application link was kept.");
        }
      };

      await retrySave.current();
    });
  }

  async function runSave(save: () => Promise<void>) {
    saving.current = true;
    setIsSaving(true);
    setError("");
    try {
      await save();
      router.push("/applications");
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not save the application.");
    } finally {
      saving.current = false;
      setIsSaving(false);
    }
  }

  return (
    <main className="w-full min-w-0 flex-1 bg-stone-100 text-slate-900" style={{ colorScheme: "light" }}>
      <div className="mx-auto max-w-7xl px-4 py-5 md:px-8 md:py-8">
        <nav aria-label="Breadcrumb" className="flex gap-2 text-sm text-slate-600">
          <Link href="/applications" className="font-medium text-teal-800 hover:underline">Applications</Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page">Add application</span>
        </nav>
        <h1 className="mt-2 text-[26px] font-bold tracking-tight md:text-4xl md:font-semibold md:text-teal-950">Add application</h1>
        <p className="mt-2 text-sm text-slate-600">Only the job title and company are required.</p>

        <form onSubmit={saveApplication} className="mt-4 space-y-4 md:mt-6 md:space-y-5">
          <fieldset disabled={isSaving || Boolean(savedApplicationId)} className="min-w-0 space-y-4 max-md:[&_input:not([type=checkbox])]:text-base max-md:[&_select]:text-base max-md:[&_textarea]:text-base md:space-y-5">
          <FormSection mobileStack icon="jobs" title="The job" description="What you are applying for.">
            <Field label="Job title (required)">
              <input name="title" placeholder="e.g. Data Analyst" required className={inputClass} />
            </Field>
            <Field label="Company (required)">
              <input name="company" placeholder="e.g. Bayu Analytics" required className={inputClass} />
            </Field>
            <Field label="Location">
              <input name="location" placeholder="e.g. Kuala Lumpur" className={inputClass} />
            </Field>
            <Field label="Work type">
              <Options name="workType" options={["On-site", "Hybrid", "Remote"]} />
            </Field>
            <Field label="Job posting link" wide>
              <input name="jobUrl" type="url" placeholder="https://" className={inputClass} />
            </Field>
          </FormSection>

          <FormSection mobileStack icon="documents" title="Job spec" description="Keep a copy of the posting details.">
            <Field label="Employment type">
              <Options name="employmentType" options={["Full-time", "Part-time", "Contract", "Internship", "Freelance"]} />
            </Field>
            <Field label="Experience level">
              <Options name="experienceLevel" options={["Internship", "Entry level", "Mid level", "Senior", "Lead"]} />
            </Field>
            <Field label="Salary from (RM per month)">
              <input name="salaryFrom" type="number" min="0" step="0.01" placeholder="e.g. 4500" className={inputClass} />
            </Field>
            <Field label="Salary to (RM per month)">
              <input name="salaryTo" type="number" min="0" step="0.01" placeholder="e.g. 6000" className={inputClass} />
            </Field>
            <Field label="Key requirements" wide>
              <input name="requirements" placeholder="e.g. SQL, Excel, stakeholder reporting" className={inputClass} />
            </Field>
            <Field label="Job description" wide>
              <textarea name="description" rows={6} placeholder="Paste the job description here" className={inputClass} />
            </Field>
          </FormSection>

          <FormSection mobileStack icon="chart" title="Status" description="Where it stands and what happens next.">
            <Field label="Stage">
              <select key={defaultStage} name="status" defaultValue={defaultStage} required className={inputClass}>
                {stages.map((stage) => <option key={stage.value} value={stage.value}>{stage.label}</option>)}
              </select>
            </Field>
            <Field label="Source">
              <Options name="source" options={sources} />
            </Field>
            <Field label="Date applied">
              <input name="appliedDate" type="date" className={inputClass} />
            </Field>
            <Field label="Next step">
              <input name="nextStep" placeholder="e.g. Follow up by email" className={inputClass} />
            </Field>
            <Field label="Next step date">
              <input name="followUpDate" type="date" className={inputClass} />
            </Field>
          </FormSection>

          <FormSection mobileStack icon="documents" title="Attachments" description="Select resumes and cover letters from Documents. You can attach more than one.">
            {attachmentError ? (
              <p role="status" className="text-sm text-slate-600 sm:col-span-2">Could not load documents. You can still save and attach them from Application Details.</p>
            ) : !attachments ? (
              <p role="status" className="text-sm text-slate-600 sm:col-span-2">Loading documents…</p>
            ) : !attachments.length ? (
              <p className="text-sm text-slate-600 sm:col-span-2">No resumes or cover letters in Documents yet.</p>
            ) : (
              <div className="grid gap-4 md:col-span-2 md:grid-cols-2">
                {["Resume", "Cover letter"].map((category) => {
                  const options = attachments.filter((attachment) => attachment.category === category);
                  return (
                    <fieldset key={category} className="min-w-0">
                      <legend className="mb-2 text-sm font-medium">{category === "Resume" ? "Resumes" : "Cover letters"}</legend>
                      {options.length ? (
                        <div className="max-h-48 space-y-1 overflow-y-auto rounded-xl border border-stone-200 p-2">
                          {options.map(({ id, name }) => (
                            <label key={id} className="flex min-h-10 items-center gap-3 rounded-lg px-2 text-sm hover:bg-stone-50">
                              <input type="checkbox" name="attachmentId" value={id} className="size-4 shrink-0 accent-teal-800" />
                              <span className="min-w-0 [overflow-wrap:anywhere]">{name}</span>
                            </label>
                          ))}
                        </div>
                      ) : <p className="text-sm text-slate-600">No files in this category.</p>}
                    </fieldset>
                  );
                })}
              </div>
            )}
          </FormSection>

          <FormSection mobileStack icon="contacts" title="Contact" description="Link an available contact or create a new one here.">
            <Field label="Contact person" wide>
              <select value={contactChoice} onChange={(event) => setContactChoice(event.target.value)} className={inputClass}>
                <option value="">No contact</option>
                <option value="new">Add a new contact</option>
                {contacts?.map((contact) => (
                  <option key={contact.id} value={contact.id}>{contact.full_name} · {contact.company}</option>
                ))}
              </select>
            </Field>
            {contactError && <p role="status" className="text-sm text-slate-600 sm:col-span-2">Could not load existing contacts. You can still add a new one.</p>}
            {!contactError && !contacts && <p role="status" className="text-sm text-slate-600 sm:col-span-2">Loading existing contacts…</p>}
            {contacts && <p className="text-sm text-slate-600 sm:col-span-2">Contacts already linked to an application keep their existing link.</p>}
            {contactChoice === "new" && (
              <>
                <Field label="Full name (required)">
                  <input name="contactName" placeholder="e.g. Daniel Lim" required className={inputClass} />
                </Field>
                <Field label="Company">
                  <input name="contactCompany" placeholder="Defaults to the application company" className={inputClass} />
                </Field>
                <Field label="Relationship">
                  <Options name="contactRelationship" options={["Recruiter", "Hiring manager", "Referral", "HR", "Other"]} />
                </Field>
                <Field label="Their job title">
                  <input name="contactJobTitle" className={inputClass} />
                </Field>
                <Field label="Email">
                  <input name="contactEmail" type="email" className={inputClass} />
                </Field>
                <Field label="Phone">
                  <input name="contactPhone" type="tel" className={inputClass} />
                </Field>
              </>
            )}
          </FormSection>

          <FormSection mobileStack icon="message" title="Notes" description="Anything worth remembering.">
            <Field label="Notes" wide>
              <textarea name="notes" rows={4} placeholder="Why this role, who referred you, or questions to ask" className={inputClass} />
            </Field>
          </FormSection>

          </fieldset>

          <div className="z-30 space-y-2 max-md:sticky max-md:bottom-[calc(4.75rem+env(safe-area-inset-bottom))] max-md:rounded-2xl max-md:border max-md:border-stone-200 max-md:bg-white max-md:p-2 max-md:shadow-md md:rounded-2xl md:border md:border-stone-200 md:bg-white md:p-4 md:shadow-sm">
            {savedApplicationId && error && (
              <p className="text-sm text-slate-700">The application was saved. Retry to finish linking or{" "}
                <Link href={`/applications/${savedApplicationId}`} className="font-medium text-teal-800 underline">open the saved application</Link>.
              </p>
            )}
            {error && <p role="alert" className="break-words text-sm font-medium text-red-700">{error}</p>}

            <div className="flex items-stretch justify-end gap-2 md:gap-3">
              <Link href="/applications" className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl border border-stone-300 bg-white px-4 text-sm font-medium hover:bg-stone-50 md:px-5">
                Cancel
              </Link>
              <button type="submit" disabled={isSaving}
                className="min-h-11 min-w-0 flex-1 rounded-xl bg-teal-800 px-4 text-sm font-semibold text-white hover:bg-teal-900 disabled:opacity-60 md:flex-none md:px-5">
                {isSaving ? "Saving…" : savedApplicationId ? "Retry linking" : "Save application"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </main>
  );
}
