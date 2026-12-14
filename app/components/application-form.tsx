import { MobileMenuIcon } from "./icons";
import type { ComponentProps, ReactNode } from "react";

export const inputClass = "w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm focus-visible:outline-2 focus-visible:outline-teal-700";

export function FormSection({ title, description, children, icon, mobileStack = false }: {
  title: string;
  description: string;
  children: ReactNode;
  mobileStack?: boolean;
  icon?: ComponentProps<typeof MobileMenuIcon>["name"];
}) {
  return (
    <section className={`grid gap-5 rounded-2xl border border-stone-200 bg-white p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] ${icon ? "md:border-t-4 md:border-t-teal-700 md:shadow-sm" : ""}`}>
      <div>
        {icon && (
          <span className="mb-3 hidden size-10 place-items-center rounded-xl bg-teal-50 text-teal-800 md:grid">
            <MobileMenuIcon name={icon} />
          </span>
        )}
        <h2 className="text-lg font-semibold">{title}</h2>
        <p className="mt-1 text-sm text-slate-600">{description}</p>
      </div>
      <div className={`grid min-w-0 content-start gap-4 ${mobileStack ? "md:grid-cols-2 max-md:[&>*]:col-span-1" : "sm:grid-cols-2"} ${icon ? "md:rounded-xl md:border md:border-teal-900/10 md:bg-teal-50/40 md:p-4" : ""}`}>{children}</div>
    </section>
  );
}

export function Field({ label, wide, children }: {
  label: string;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <label className={wide ? "block min-w-0 sm:col-span-2" : "block min-w-0"}>
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      {children}
    </label>
  );
}

export function Options({ name, options, value = "" }: { name: string; options: string[]; value?: string }) {
  return (
    <select name={name} className={inputClass} defaultValue={value}>
      <option value="">Select an option</option>
      {value && !options.includes(value) && <option>{value}</option>}
      {options.map((option) => <option key={option}>{option}</option>)}
    </select>
  );
}
