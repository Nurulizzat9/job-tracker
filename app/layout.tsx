import { PipelineStages } from "./components/pipeline-stages";
import { Suspense } from "react";
import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import Link from "next/link";
import JobtrackBrand from "./components/jobtrack-brand";
import LogoutButton from "./components/logout-button";
import { SettingsIcon } from "./components/icons";
import NavLink from "./components/nav-link";
import AccountControls from "./components/account-controls";
import MobileNavigation from "./components/mobile-navigation";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Jobtrack",
  description: "Track your job applications, interviews, contacts and documents.",
};

export const viewport: Viewport = { viewportFit: "cover" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <PipelineStages>
          <header className="app-navigation md:border-b md:border-slate-200 md:bg-white">
            <div className="mx-auto max-w-7xl md:flex md:items-center md:justify-between md:gap-3 md:px-5 md:py-3 xl:px-8">
              <nav aria-label="Main Navigation" className="hidden flex-wrap items-center gap-2 md:flex">
                <Link href="/" aria-label="Jobtrack home" className="inline-flex min-h-10 shrink-0 items-center rounded-lg pr-3 text-slate-900">
                  <JobtrackBrand />
                </Link>
                <NavLink href="/" className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100">
                  Overview
                </NavLink>
                <NavLink href="/applications" className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100">
                  Applications
                </NavLink>
                <NavLink href="/interviews" className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100">
                  Interviews
                </NavLink>
                <NavLink href="/contacts" className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100">
                  Contacts
                </NavLink>
                <NavLink href="/documents" className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100">
                  Documents
                </NavLink>
                <NavLink href="/settings" aria-label="Settings" title="Settings" className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100">
                  <SettingsIcon />
                </NavLink>
                <LogoutButton />
              </nav>
              <Suspense><AccountControls /></Suspense>
            </div>
          </header>
          {children}
        </PipelineStages>
        <MobileNavigation />
      </body>
    </html>
  );
}
