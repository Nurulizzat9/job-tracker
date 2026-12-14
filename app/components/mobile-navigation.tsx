"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { MobileMenuIcon } from "./icons";

const tabs = [
  { href: "/", label: "Home", icon: "home" },
  { href: "/applications", label: "Jobs", icon: "jobs" },
  { href: "/interviews", label: "Interviews", icon: "interviews" },
  { href: "/contacts", label: "Contacts", icon: "contacts" },
  { href: "/more", label: "More", icon: "more" },
] as const;

function matchesPath(pathname: string | null, href: string) {
  return pathname === href || (href !== "/" && pathname?.startsWith(`${href}/`));
}

function Tabs({ pathname }: { pathname: string | null }) {
  function renderTab({ href, label, icon }: (typeof tabs)[number]) {
    const active = matchesPath(pathname, href) ||
      (href === "/more" && ["/documents", "/settings"].some((route) => matchesPath(pathname, route)));
    const creating = pathname === "/applications/new" && href === "/applications";
    return (
      <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined}
        className={`flex min-h-[54px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg text-[10px] leading-4 min-[380px]:text-[11px] focus-visible:outline-2 focus-visible:outline-teal-700 ${active && !creating ? "font-semibold text-[#0c544e]" : "font-medium text-[#555d64]"}`}>
        <span className={`grid h-7 w-11 max-w-full place-items-center rounded-full ${active && !creating ? "bg-[#d3e7e3]" : ""}`}>
          <MobileMenuIcon name={icon} />
        </span>
        {label}
      </Link>
    );
  }

  return (
    <div className="mx-auto grid max-w-xl grid-cols-[minmax(0,1fr)_3.25rem_minmax(0,1fr)] items-center px-1 py-1">
      <div className="grid min-w-0 grid-cols-2">{tabs.slice(0, 2).map(renderTab)}</div>
      <Link href="/applications/new" aria-label="Add application"
        aria-current={pathname === "/applications/new" ? "page" : undefined}
        className="grid size-[52px] -translate-y-3 place-items-center rounded-full bg-[#106d65] text-white shadow-md ring-4 ring-white hover:bg-teal-900 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-700">
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className="size-7">
          <path d="M12 5v14M5 12h14" />
        </svg>
      </Link>
      <div className="grid min-w-0 grid-cols-3">{tabs.slice(2).map(renderTab)}</div>
    </div>
  );
}

function ActiveTabs() {
  return <Tabs pathname={usePathname()} />;
}

export default function MobileNavigation() {
  return (
    <nav
      aria-label="Mobile navigation"
      className="app-navigation fixed inset-x-0 bottom-0 z-40 border-t border-[#dfddd7] bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <Suspense fallback={<Tabs pathname={null} />}>
        <ActiveTabs />
      </Suspense>
    </nav>
  );
}
