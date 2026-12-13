"use client";

import Link from "next/link";
import { usePipelineStages } from "../../components/pipeline-stages";
import { Field, FormSection, inputClass, Options } from "../../components/application-form";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { createClient } from "../../../lib/supabase/client";

export default function AddApplicationPage() {
  const stages = usePipelineStages();
  const defaultStage = stages.find((stage) => stage.value === "Disimpan")?.value
    ?? stages.find((stage) => stage.value !== "Ditolak")?.value
    ?? "";
  const router = useRouter();
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  async function saveApplication(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving) return;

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

    setIsSaving(true);

    try {
      const supabase = createClient();
      const { error: insertError } = await supabase
        .from("applications")
        .insert(application);

      if (insertError) {
        setError(`Could not save the application. ${insertError.message}`);
        return;
      }

      router.push("/applications");
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not save the application.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <main className="w-full min-w-0 flex-1 bg-stone-100 text-slate-900" style={{ colorScheme: "light" }}>
      <div className="mx-auto max-w-7xl px-5 py-8 sm:px-8">
        <nav aria-label="Breadcrumb" className="flex gap-2 text-sm text-slate-600">
          <Link href="/applications" className="font-medium text-teal-800 hover:underline">Applications</Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page">Add application</span>
        </nav>
        <h1 className="mt-2 text-4xl font-semibold tracking-tight">Add application</h1>
        <p className="mt-2 text-sm text-slate-600">Only the job title and company are required.</p>

        <form onSubmit={saveApplication} className="mt-6 space-y-5">
          <FormSection title="The job" description="What you are applying for.">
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

          <FormSection title="Job spec" description="Keep a copy of the posting details.">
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

          <FormSection title="Status" description="Where it stands and what happens next.">
            <Field label="Stage">
              <select key={defaultStage} name="status" defaultValue={defaultStage} required className={inputClass}>
                {stages.map((stage) => <option key={stage.value} value={stage.value}>{stage.label}</option>)}
              </select>
            </Field>
            <Field label="Source">
              <Options name="source" options={["LinkedIn", "JobStreet", "Hiredly", "Company site", "Referral", "Other"]} />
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

          <FormSection title="Notes" description="Anything worth remembering.">
            <Field label="Notes" wide>
              <textarea name="notes" rows={4} placeholder="Why this role, who referred you, or questions to ask" className={inputClass} />
            </Field>
          </FormSection>

          {error && <p role="alert" className="text-sm font-medium text-red-700">{error}</p>}

          <div className="flex flex-wrap justify-end gap-3">
            <Link href="/applications" className="rounded-xl border border-stone-300 bg-white px-5 py-2.5 text-sm font-medium hover:bg-stone-50">
              Cancel
            </Link>
            <button type="submit" disabled={isSaving}
              className="rounded-xl bg-teal-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-900 disabled:opacity-60">
              {isSaving ? "Saving…" : "Save application"}
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}
