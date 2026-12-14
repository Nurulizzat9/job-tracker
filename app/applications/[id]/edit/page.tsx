"use client";

import Link from "next/link";
import { defaultSources, useApplicationSources } from "../../../components/application-sources";
import { usePipelineStages } from "../../../components/pipeline-stages";
import ApplicationDocuments from "../../../components/application-documents";
import { Field, FormSection, inputClass, Options } from "../../../components/application-form";
import { useParams, useRouter } from "next/navigation";
import { Suspense, useEffect, useState, type FormEvent } from "react";
import { createClient } from "../../../../lib/supabase/client";

const columns = "title, company, location, work_type, job_url, employment_type, experience_level, salary_from, salary_to, requirements, description, status, is_closed, source, applied_date, next_step, follow_up_date, notes";
type EditableApplication = Record<string, string | number | null | boolean> & {
  title: string;
  company: string;
  status: string;
  is_closed: boolean;
};

export default function EditApplicationPage() {
  return (
    <Suspense fallback={<p className="p-8 text-sm">Loading application…</p>}>
      <EditApplicationRoute />
    </Suspense>
  );
}

function EditApplicationRoute() {
  const { id } = useParams<{ id: string }>();
  return <EditApplication key={id} id={id} />;
}

function EditApplication({ id }: { id: string }) {
  const sources = useApplicationSources() ?? defaultSources;
  const stages = usePipelineStages();
  const router = useRouter();
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [record, setRecord] = useState<EditableApplication | null>();
  const [loadError, setLoadError] = useState("");
  const detailsHref = `/applications/${id}`;

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const { data, error } = await createClient().from("applications")
          .select(columns).eq("id", id).maybeSingle();
        if (error) throw new Error(error.message);
        if (active) setRecord(data);
      } catch (error) {
        if (active) setLoadError(error instanceof Error ? error.message : "Could not load application.");
      }
    }

    void load();
    return () => { active = false; };
  }, [id]);

  async function saveApplication(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving || !record) return;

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

    const jobUrl = read("jobUrl");
    if (jobUrl && !/^https?:\/\//i.test(jobUrl)) {
      setError("Enter a job posting link starting with http:// or https://.");
      return;
    }

    const status = read("status") || record.status;
    if (status !== record.status) {
      const label = stages.find((stage) => stage.value === status)?.label ?? status;
      if (!window.confirm(`Save changes and move this application to ${label}?`)) return;
    }

    const application = {
      title,
      company,
      location: read("location") || null,
      work_type: read("workType") || null,
      job_url: jobUrl || null,
      employment_type: read("employmentType") || null,
      experience_level: read("experienceLevel") || null,
      salary_from: salaryFrom === "" ? null : Number(salaryFrom),
      salary_to: salaryTo === "" ? null : Number(salaryTo),
      requirements: read("requirements") || null,
      description: read("description") || null,
      status,
      is_closed: status === "Ditolak" || (record.status !== "Ditolak" && record.is_closed),
      source: read("source") || null,
      applied_date: read("appliedDate") || null,
      next_step: read("nextStep") || null,
      follow_up_date: read("followUpDate") || null,
      notes: read("notes") || null,
    };

    setIsSaving(true);

    try {
      const supabase = createClient();
      const { error: updateError } = await supabase
        .from("applications")
        .update(application).eq("id", id).eq("status", record.status)
        .eq("is_closed", record.is_closed).select("id").single();

      if (updateError) {
        setError(`Could not save the application. ${updateError.message}`);
        return;
      }

      router.replace(detailsHref);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not save the application.");
    } finally {
      setIsSaving(false);
    }
  }

  async function deleteApplication() {
    if (isSaving || !window.confirm("Delete this application permanently?")) return;

    setIsSaving(true);
    setError("");
    try {
      const { error } = await createClient().from("applications")
        .delete().eq("id", id).select("id").single();
      if (error) throw new Error(error.message);
      router.replace("/applications");
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not delete the application.");
    } finally {
      setIsSaving(false);
    }
  }

  const value = (name: string) => String(record?.[name] ?? "");

  return (
    <main className="w-full min-w-0 flex-1 bg-stone-100 text-slate-900" style={{ colorScheme: "light" }}>
      <div className="mx-auto max-w-7xl px-4 py-5 md:px-8 md:py-8">
        <nav aria-label="Breadcrumb" className="flex flex-wrap gap-2 text-sm text-slate-600">
          <Link href="/applications" className="font-medium text-teal-800 hover:underline">Applications</Link>
          <span aria-hidden="true">/</span>
          {record && (
            <>
              <Link href={detailsHref} className="font-medium text-teal-800 hover:underline">{record.title}, {record.company}</Link>
              <span aria-hidden="true">/</span>
            </>
          )}
          <span aria-current="page">Edit</span>
        </nav>
        <h1 className="mt-2 text-[26px] font-bold tracking-tight md:text-4xl md:font-semibold md:text-teal-950">Edit application</h1>
        {loadError ? (
          <p role="alert" className="mt-4 text-sm text-red-700">{loadError}</p>
        ) : !record ? (
          <p className="mt-4 text-sm text-slate-600">{record === undefined ? "Loading application…" : "Application not found."}</p>
        ) : (
          <>
            <p className="mt-2 text-sm text-slate-600">Changes apply to {record.title} at {record.company}.</p>
        <div className="mt-6 space-y-5">
          <form id="edit-application-form" onSubmit={saveApplication} className="space-y-5 max-md:[&_input]:text-base max-md:[&_select]:text-base">
          <FormSection mobileStack icon="jobs" title="The job" description="What you are applying for.">
            <Field label="Job title (required)">
              <input name="title" defaultValue={value("title")} placeholder="e.g. Data Analyst" required className={inputClass} />
            </Field>
            <Field label="Company (required)">
              <input name="company" defaultValue={value("company")} placeholder="e.g. Bayu Analytics" required className={inputClass} />
            </Field>
            <Field label="Location">
              <input name="location" defaultValue={value("location")} placeholder="e.g. Kuala Lumpur" className={inputClass} />
            </Field>
            <Field label="Work type">
              <Options name="workType" value={value("work_type")} options={["On-site", "Hybrid", "Remote"]} />
            </Field>
            <Field label="Job posting link" wide>
              <input name="jobUrl" defaultValue={value("job_url")} type="url" placeholder="https://" className={inputClass} />
            </Field>
          </FormSection>

          <FormSection mobileStack icon="documents" title="Job spec" description="Keep a copy of the posting details.">
            <Field label="Employment type">
              <Options name="employmentType" value={value("employment_type")} options={["Full-time", "Part-time", "Contract", "Internship", "Freelance"]} />
            </Field>
            <Field label="Experience level">
              <Options name="experienceLevel" value={value("experience_level")} options={["Internship", "Entry level", "Mid level", "Senior", "Lead"]} />
            </Field>
            <Field label="Salary from (RM per month)">
              <input name="salaryFrom" defaultValue={value("salary_from")} type="number" min="0" step="0.01" placeholder="e.g. 4500" className={inputClass} />
            </Field>
            <Field label="Salary to (RM per month)">
              <input name="salaryTo" defaultValue={value("salary_to")} type="number" min="0" step="0.01" placeholder="e.g. 6000" className={inputClass} />
            </Field>
            <Field label="Key requirements" wide>
              <input name="requirements" defaultValue={value("requirements")} placeholder="e.g. SQL, Excel, stakeholder reporting" className={inputClass} />
            </Field>
            <Field label="Job description" wide>
              <textarea name="description" defaultValue={value("description")} rows={6} placeholder="Paste the job description here" className={inputClass} />
            </Field>
          </FormSection>

          <FormSection mobileStack icon="chart" title="Status" description="Where it stands and what happens next.">
            <Field label="Stage">
              <select name="status" defaultValue={record.status} className={inputClass}>
                {stages.map((stage) => <option key={stage.value} value={stage.value}>{stage.label}</option>)}
              </select>
            </Field>
            <Field label="Source">
              <Options name="source" value={value("source")} options={sources} />
            </Field>
            <Field label="Date applied">
              <input name="appliedDate" defaultValue={value("applied_date")} type="date" className={inputClass} />
            </Field>
            <Field label="Next step">
              <input name="nextStep" defaultValue={value("next_step")} placeholder="e.g. Follow up by email" className={inputClass} />
            </Field>
            <Field label="Next step date">
              <input name="followUpDate" defaultValue={value("follow_up_date")} type="date" className={inputClass} />
            </Field>
          </FormSection>

          </form>
          <FormSection mobileStack icon="documents" title="Attachments" description="Manage the files and contacts linked to this application.">
            <div className="min-w-0 sm:col-span-2">
              <ApplicationDocuments applicationId={id} />
              <Link href="/contacts" className="mt-4 inline-block text-sm font-medium text-teal-800 hover:underline">
                Manage linked contacts
              </Link>
            </div>
          </FormSection>

          <FormSection mobileStack icon="message" title="Notes" description="Anything worth remembering.">
            <Field label="Notes" wide>
              <textarea name="notes" form="edit-application-form" defaultValue={value("notes")} rows={4} placeholder="Why this role, who referred you, or questions to ask" className={`${inputClass} max-md:text-base`} />
            </Field>
          </FormSection>

          <div className="z-30 space-y-2 max-md:sticky max-md:bottom-[calc(4.75rem+env(safe-area-inset-bottom))] max-md:rounded-2xl max-md:border max-md:border-stone-200 max-md:bg-white max-md:p-2 max-md:shadow-md md:rounded-2xl md:border md:border-stone-200 md:bg-white md:p-4 md:shadow-sm">
            {error && <p role="alert" className="break-words text-sm font-medium text-red-700">{error}</p>}
            <div className="flex items-stretch justify-end gap-2 md:gap-3">
              <Link href={detailsHref} className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl border border-stone-300 bg-white px-4 text-sm font-medium hover:bg-stone-50 md:px-5">
                Cancel
              </Link>
              <button type="submit" form="edit-application-form" disabled={isSaving}
                className="min-h-11 min-w-0 flex-1 rounded-xl bg-teal-800 px-4 text-sm font-semibold text-white hover:bg-teal-900 disabled:opacity-60 md:flex-none md:px-5">
                {isSaving ? "Saving…" : "Save changes"}
              </button>
            </div>
          </div>
        <section className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-stone-200 bg-white p-5 sm:p-6 md:border-red-200 md:bg-red-50/40">
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold">Delete this application</h2>
            <p className="mt-1 text-sm text-slate-600">
              Permanently removes the application, its notes and timeline. Documents and contacts are kept.
            </p>
          </div>
          <button type="button" disabled={isSaving} onClick={() => void deleteApplication()}
            className="rounded-xl border border-red-300 px-4 py-2.5 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-60">
            Delete application
          </button>
        </section>
        </div>
          </>
        )}
      </div>
    </main>
  );
}
