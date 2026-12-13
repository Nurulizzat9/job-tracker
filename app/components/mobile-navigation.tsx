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
  return (
    <div className="mx-auto grid max-w-xl grid-cols-5 px-2 py-1">
      {tabs.map(({ href, label, icon }) => {
        const active = matchesPath(pathname, href) ||
          (href === "/more" && ["/documents", "/settings"].some((route) => matchesPath(pathname, route)));

        return (
          <Link
            key={href}
            href={href}
            aria-current={pathname === href ? "page" : undefined}
            className={`flex min-h-[54px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg text-[12px] leading-4 focus-visible:outline-2 focus-visible:outline-teal-700 ${active ? "font-semibold text-[#0c544e]" : "font-medium text-[#555d64]"}`}
          >
            <span className={`grid h-7 w-12 place-items-center rounded-full ${active ? "bg-[#d3e7e3]" : ""}`}>
              <MobileMenuIcon name={icon} />
            </span>
            {label}
          </Link>
        );
      })}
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
