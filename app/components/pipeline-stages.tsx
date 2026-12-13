"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { createClient } from "../../lib/supabase/client";

export const stageBadges: Record<string, { label: string; color: string; dot: string }> = {
    Disimpan: { label: "Saved", color: "bg-stone-100 text-stone-700", dot: "border border-current" },
    Dipohon: { label: "Applied", color: "bg-teal-50 text-teal-800", dot: "bg-teal-700" },
    Saringan: { label: "Screening", color: "bg-teal-100 text-teal-900", dot: "bg-teal-800" },
    Temuduga: { label: "Interview", color: "bg-amber-100 text-amber-900", dot: "bg-amber-700" },
    Tawaran: { label: "Offer", color: "bg-teal-700 text-white", dot: "bg-white" },
    Ditolak: { label: "Rejected", color: "bg-red-100 text-red-900", dot: "bg-red-700" },
};

export type PipelineStage = { value: string; label: string };

const defaults = Object.entries(stageBadges).map(([value, style]) => ({ value, label: style.label }));
const PipelineContext = createContext(defaults);

export function readPipelineStages(value: unknown, hidden: unknown = []): PipelineStage[] {
    if (!Array.isArray(value)) return defaults;
    const stages: PipelineStage[] = [];
    const seen = new Set<string>();
    for (const item of value) {
        if (typeof item?.value !== "string" || typeof item?.label !== "string") continue;
        const key = item.value;
        const label = item.label.trim().slice(0, 50);
        if (!label || seen.has(key) || !(Object.hasOwn(stageBadges, key) || /^custom_[0-9a-f-]{36}$/.test(key))) continue;
        seen.add(key);
        stages.push({ value: key, label });
    }
    const hiddenStages = new Set(Array.isArray(hidden) ? hidden : []);
    return [...stages, ...defaults.filter((stage) => !seen.has(stage.value) && !hiddenStages.has(stage.value))];
}

export function PipelineStages({ children }: { children: ReactNode }) {
    const [stages, setStages] = useState(defaults);

    useEffect(() => {
        const { data: { subscription } } = createClient().auth.onAuthStateChange((_event, session) => {
            const metadata = session?.user.user_metadata;
            setStages(readPipelineStages(metadata?.pipeline_stages, metadata?.hidden_pipeline_stages));
        });
        return () => subscription.unsubscribe();
    }, []);

    return <PipelineContext.Provider value={stages}>{children}</PipelineContext.Provider>;
}

export function usePipelineStages() {
    return useContext(PipelineContext);
}
