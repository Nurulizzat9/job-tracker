"use client";

import Link from "next/link";
import { usePipelineStages } from "../components/pipeline-stages";
import { StageBadge } from "../components/stage-badge";
import { createClient } from "../../lib/supabase/client";
import { useEffect, useState } from "react";
import { EyeIcon } from "../components/icons";

type Application = {
    id: string;
    title: string;
    company: string;
    status?: string;
    followUpDate?: string;
    nextStep: string | null;
    appliedDate: string | null;
    source: string | null;
    jobUrl: string | null;
}

const followUpFormat = new Intl.DateTimeFormat("en-GB", {
    weekday: "short", day: "numeric", month: "short", timeZone: "UTC",
});

function getJobLink(value: string | null) {
    if (!value) return null;

    try {
        const url = new URL(value);
        return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
    } catch {
        return null;
    }
}

export default function ApplicationsPage() {
    const stages = usePipelineStages();
    const [applications, setApplications] = useState<Application[] | null>(null);
    const [loadError, setLoadError] = useState("");
    const [search, setSearch] = useState("");
    const [selectedStage, setSelectedStage] = useState("all");
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [isUpdating, setIsUpdating] = useState(false);
    const [updateError, setUpdateError] = useState<{ id: string; message: string } | null>(null);

    useEffect(() => {
        let cancelled = false;

        async function loadApplications() {
            try {
                const supabase = createClient();

                const { data, error } = await supabase
                    .from("applications")
                    .select("id, title, company, status, follow_up_date, next_step, applied_date, source, job_url")
                    .order("created_at", { ascending: false });

                if (error) throw new Error(error.message);

                if (!cancelled) {
                    setApplications(
                        (data ?? []).map((row) => ({
                            id: row.id,
                            title: row.title,
                            company: row.company,
                            status: row.status,
                            followUpDate: row.follow_up_date ?? undefined,
                            nextStep: row.next_step,
                            appliedDate: row.applied_date,
                            source: row.source,
                            jobUrl: row.job_url,
                        })),
                    );
                }
            } catch (error) {
                if (!cancelled) {
                    setLoadError(
                        error instanceof Error ? error.message : "Something went wrong.",
                    );
                }
            }
        }

        void loadApplications();

        return () => {
            cancelled = true;
        };
    }, []);

    const query = search.trim().toLowerCase();
    const records = applications ?? [];

    const stageFilters = [
        { value: "all", label: "All" },
        ...stages,
    ];

    const filteredApplications = records.filter((application) => {
        const status = application.status ?? "Disimpan";

        const matchesStage = selectedStage === "all" || status === selectedStage;
        const matchesSearch =
            application.title.toLowerCase().includes(query) ||
            application.company.toLowerCase().includes(query);

        return matchesStage && matchesSearch;
    });

    const selectedApplication = filteredApplications.find(
        (application) => application.id === selectedId,
    );

    async function rejectApplication(id: string) {
        if (isUpdating || !window.confirm("Mark this application as rejected and close it?")) return;
        setIsUpdating(true);
        setUpdateError(null);

        try {
            const supabase = createClient();
            const { data, error } = await supabase
                .from("applications")
                .update({ status: "Ditolak", is_closed: true })
                .eq("id", id)
                .select("id, status")
                .single();

            if (error) throw new Error(error.message);

            setApplications((current) => current?.map((application) =>
                application.id === data.id
                    ? { ...application, status: data.status }
                    : application,
            ) ?? null);
        } catch (error) {
            setUpdateError({
                id,
                message: error instanceof Error ? error.message : "Could not update the application.",
            });
        } finally {
            setIsUpdating(false);
        }
    }

    return (
        <main className="w-full min-w-0 flex-1 bg-[#f5f4f1] text-slate-900 md:bg-stone-100">
            <div className="mx-auto max-w-7xl px-4 py-5 md:px-8 md:py-8">
                <div className="flex items-center justify-between gap-3">
                    <div>
                        <h1 className="text-[26px] font-bold leading-tight tracking-tight md:text-4xl md:font-semibold">Applications</h1>
                        {applications && <p className="mt-0.5 text-sm text-slate-600 md:mt-2">
                            {records.length} {records.length === 1 ? "role" : "roles"} tracked
                        </p>}
                    </div>
                    <Link
                        href="/applications/new"
                        aria-label="Add application"
                        className="hidden size-11 shrink-0 items-center justify-center rounded-xl bg-[#106d65] text-white hover:bg-teal-900 disabled:opacity-60 md:inline-flex md:h-auto md:w-auto md:bg-teal-800 md:px-4 md:py-2.5 md:text-sm md:font-semibold"
                    >
                        + Add application
                    </Link>
                </div>

                <div className="mt-4 flex min-w-0 flex-col items-stretch gap-2 md:mt-6 md:flex-row md:flex-wrap md:items-center md:gap-3 md:rounded-2xl md:border md:border-stone-200 md:border-t-4 md:border-t-teal-700 md:bg-white md:p-4 md:shadow-sm">
                    <label htmlFor="application-search" className="sr-only">
                        Search company or role
                    </label>
                    <input id="application-search" type="search" placeholder="Search company or role" value={search}
                        onChange={(event) => setSearch(event.target.value)} className="w-full rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-base focus-visible:outline-2 focus-visible:outline-teal-700 md:max-w-72 md:text-sm" />
                    <div role="group" aria-label="Filter by stage" className="flex min-w-0 gap-2 overflow-x-auto py-1 md:flex-wrap md:gap-1 md:overflow-visible md:rounded-xl md:bg-teal-50 md:p-1">
                        {stageFilters.map(({ value, label }) => {
                            const isSelected = selectedStage === value;
                            const count =
                                value === "all"
                                    ? records.length
                                    : records.filter(
                                        (application) => (application.status ?? "Disimpan") === value,
                                    ).length;

                            return (
                                <button
                                    key={value}
                                    type="button"
                                    aria-pressed={isSelected}
                                    onClick={() => setSelectedStage(value)}
                                    className={`shrink-0 whitespace-nowrap rounded-full border px-3 py-2.5 text-sm font-medium md:rounded-lg md:border-transparent md:py-2 ${isSelected
                                        ? "border-slate-900 bg-slate-900 text-white md:bg-teal-800"
                                        : "border-stone-300 bg-white text-slate-700 hover:bg-stone-50 md:bg-transparent md:hover:bg-white"
                                        }`}
                                >
                                    {label} <span className="ml-1 tabular-nums">{count}</span>
                                </button>
                            );
                        })}
                    </div>
                </div>

                <div className={`mt-3 grid items-start gap-4 md:mt-6 ${selectedApplication ? "lg:grid-cols-[minmax(0,1fr)_20rem]" : ""
                    }`}>
                    <div className="min-w-0">
                        {loadError ? (
                            <p role="alert" className="mt-4 text-sm text-red-700">
                                Could not load applications. {loadError}
                            </p>
                        ) : applications === null ? (
                            <p className="mt-4 text-slate-600">Loading applications…</p>
                        ) : applications.length === 0 ? (
                            <p className="mt-4 text-slate-600">
                                No applications yet. Click Add application to get started.
                            </p>
                        ) : filteredApplications.length === 0 ? (
                            <p className="mt-4 text-slate-600">
                                No applications match your search or filters.
                            </p>
                        ) : (
                            <>
                                <ul className="grid gap-2.5 md:hidden">
                                    {filteredApplications.map((application) => (
                                        <li key={application.id}>
                                            <Link href={`/applications/${application.id}`} className="block rounded-2xl border border-[#dfddd7] bg-white px-4 py-3.5 hover:border-teal-700 focus-visible:outline-2 focus-visible:outline-teal-700">
                                                <div className="flex items-center justify-between gap-2">
                                                    <div className="min-w-0 [overflow-wrap:anywhere]">
                                                        <h2 className="font-semibold">{application.title}</h2>
                                                        <p className="text-sm text-slate-600">{application.company}</p>
                                                    </div>
                                                    <div className="max-w-[45%] shrink-0 [overflow-wrap:anywhere]">
                                                        <StageBadge status={application.status ?? "Disimpan"} />
                                                    </div>
                                                </div>
                                                {(application.nextStep || application.followUpDate) && (
                                                    <p className="mt-2.5 text-sm text-slate-600 [overflow-wrap:anywhere]">
                                                        {application.nextStep || "Follow up"}
                                                        {application.followUpDate && (
                                                            <> · <time dateTime={application.followUpDate}>{followUpFormat.format(new Date(application.followUpDate + "T00:00:00Z"))}</time></>
                                                        )}
                                                    </p>
                                                )}
                                            </Link>
                                        </li>
                                    ))}
                                </ul>
                            <div className="hidden overflow-x-auto md:block rounded-2xl border border-stone-200 bg-white text-slate-900 md:shadow-sm">
                                <table className="w-full min-w-[480px] text-left text-sm">
                                    <caption className="sr-only">Job applications</caption>

                                    <thead className="bg-teal-50 text-xs uppercase tracking-wide text-teal-900">
                                        <tr>
                                            <th scope="col" className="px-4 py-3">Role</th>
                                            <th scope="col" className="px-4 py-3">Stage</th>
                                            <th scope="col" className="px-4 py-3">Applied</th>
                                            <th scope="col" className="px-4 py-3">Source</th>
                                            <th scope="col" className="px-4 py-3">Next step</th>
                                            <th scope="col" className="px-3 py-3">
                                                <span className="sr-only">View details</span>
                                            </th>
                                        </tr>
                                    </thead>

                                    <tbody className="divide-y divide-stone-200">
                                        {filteredApplications.map((application) => {
                                            const status = application.status ?? "Disimpan";
                                            const jobLink = getJobLink(application.jobUrl);

                                            return (
                                                <tr key={application.id}
                                                    className={
                                                        selectedId === application.id ? "bg-teal-50" : "hover:bg-teal-50/50"
                                                    }>
                                                    <th scope="row" className="px-4 py-4 font-semibold [overflow-wrap:anywhere]">
                                                        <button type="button" aria-pressed={selectedId === application.id}
                                                            onClick={() => setSelectedId((currentId) =>
                                                                currentId === application.id ? null : application.id,
                                                            )}
                                                            className="text-left hover:text-teal-800 hover:underline">
                                                            {application.title}
                                                        </button>
                                                        <span className="block font-normal text-slate-600">
                                                            {application.company}
                                                        </span>
                                                    </th>

                                                    <td className="px-4 py-4">
                                                        <StageBadge status={status} />
                                                    </td>

                                                    <td className="whitespace-nowrap px-4 py-4">
                                                        {application.appliedDate ? (
                                                            <time dateTime={application.appliedDate}>
                                                                {new Intl.DateTimeFormat("en-GB", {
                                                                    day: "numeric",
                                                                    month: "short",
                                                                    year: "numeric",
                                                                    timeZone: "UTC",
                                                                }).format(new Date(`${application.appliedDate}T00:00:00Z`))}
                                                            </time>
                                                        ) : (
                                                            "—"
                                                        )}
                                                    </td>

                                                    <td className="px-4 py-4">
                                                        {jobLink ? (
                                                            <a href={jobLink} target="_blank" rel="noopener noreferrer" className="font-medium text-teal-800 underline decoration-teal-700/40 underline-offset-2 hover:decoration-current">
                                                                {application.source || "Job posting"}
                                                            </a>
                                                        ) : (
                                                            application.source || "—"
                                                        )}
                                                    </td>

                                                    <td className="px-4 py-4">
                                                        {application.followUpDate ? (
                                                            <>
                                                                <span className="block">Follow up</span>
                                                                <time dateTime={application.followUpDate} className="text-slate-600">
                                                                    {application.followUpDate}
                                                                </time>
                                                            </>
                                                        ) : (
                                                            <span className="text-slate-600">—</span>
                                                        )}
                                                    </td>

                                                    <td className="px-3 py-4 text-right">
                                                        <Link
                                                            href={`/applications/${application.id}`}
                                                            aria-label={`View details for ${application.title} at ${application.company}`}
                                                            title="View full details"
                                                            className="inline-flex size-10 items-center justify-center rounded-lg border border-teal-900/10 bg-teal-50 text-teal-800 hover:border-teal-700 hover:bg-teal-100 focus-visible:outline-2 focus-visible:outline-teal-700"
                                                        >
                                                            <EyeIcon />
                                                        </Link>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                            </>
                        )}
                    </div>

                    {selectedApplication && (
                        <aside
                            aria-labelledby="application-details"
                            className="hidden rounded-2xl border border-stone-200 border-t-4 border-t-teal-700 bg-white p-5 shadow-sm md:block"
                        >
                            <h2 id="application-details" className="font-semibold">
                                Application details
                            </h2>

                            <div className="mt-4">
                                <h3 className="text-lg font-semibold">{selectedApplication.title}</h3>
                                <p className="text-sm text-slate-600">{selectedApplication.company}</p>

                                <dl className="mt-4 space-y-3 text-sm">
                                    <div>
                                        <dt className="font-medium">Stage</dt>
                                        <dd className="text-slate-600">
                                            <StageBadge status={selectedApplication.status ?? "Disimpan"} />
                                        </dd>
                                    </div>
                                    <div>
                                        <dt className="font-medium">Follow-up</dt>
                                        <dd className="text-slate-600">
                                            {selectedApplication.followUpDate || "Not scheduled"}
                                        </dd>
                                    </div>
                                </dl>

                                {selectedApplication.status !== "Ditolak" && stages.some((stage) => stage.value === "Ditolak") && (
                                    <button
                                        type="button"
                                        disabled={isUpdating}
                                        onClick={() => void rejectApplication(selectedApplication.id)}
                                        className="mt-4 rounded-xl border border-stone-300 px-3 py-2 text-sm font-medium hover:bg-stone-50 disabled:opacity-60"
                                    >
                                        Mark as rejected
                                    </button>
                                )}

                                {isUpdating && selectedApplication.status !== "Ditolak" && (
                                    <p role="status" className="mt-2 text-sm text-slate-600">Saving…</p>
                                )}

                                {updateError?.id === selectedApplication.id && (
                                    <p role="alert" className="mt-2 text-sm text-red-700">
                                        {updateError.message}
                                    </p>
                                )}
                            </div>
                        </aside>
                    )}
                </div>
            </div>
        </main>
    );
}