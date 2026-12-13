"use client";

import { stageBadges, usePipelineStages } from "./pipeline-stages";

export function StageBadge({ status }: { status: string }) {
    const stages = usePipelineStages();
    const badge = stageBadges[status] ?? { color: "bg-sky-100 text-sky-900", dot: "bg-sky-700" };
    const label = stages.find((stage) => stage.value === status)?.label ?? stageBadges[status]?.label ?? "Unknown stage";

    return (
        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${badge.color}`}>
            <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${badge.dot}`} />
            {label}
        </span>
    );
}
