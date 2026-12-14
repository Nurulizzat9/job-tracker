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
import MobileHeader from "./components/mobile-header";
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
        <nav aria-label="Main Navigation" className="app-navigation hidden border-b border-slate-200 bg-white md:block">
          <div className="mx-auto flex max-w-7xl flex-wrap gap-2 px-5 py-3 sm:px-8">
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
            <NavLink href="/settings" aria-label="Settings" title="Settings" className="ml-auto inline-flex size-10 shrink-0 items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100">
              <SettingsIcon />
            </NavLink>
            <LogoutButton />
          </div>
        </nav>
        <PipelineStages>
          <Suspense><MobileHeader /></Suspense>
          {children}
        </PipelineStages>
        <MobileNavigation />
      </body>
    </html>
  );
}
