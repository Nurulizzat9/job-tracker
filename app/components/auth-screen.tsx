"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { createClient } from "../../lib/supabase/client";

import { AppleIcon, EyeIcon, EyeOffIcon, GoogleIcon } from "./icons";

type Mode = "login" | "register" | "forgot" | "reset";
const fields = "h-12 w-full rounded-xl border border-[#cbc7bf] bg-white px-3.5 text-base outline-none focus:border-[#106d65] focus:ring-2 focus:ring-teal-700/20";
const socialButton = "grid h-14 w-24 place-items-center rounded-2xl border border-white bg-white/60 shadow-sm transition hover:bg-white hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-700 disabled:opacity-50";
const link = "font-medium text-[#005b54] hover:underline";
const pipeline = [
  { stage: "Applied", count: 17, color: "bg-[#61b4ac]" },
  { stage: "Screening", count: 6, color: "bg-[#61b4ac]" },
  { stage: "Interview", count: 4, color: "bg-[#f3a460]" },
  { stage: "Offer", count: 1, color: "bg-white" },
];
const copy = {
  login: ["Welcome back", "Log in to keep tracking your job search.", "Log in"],
  register: ["Create your account", "Start tracking your job search in a minute.", "Create account"],
  forgot: ["Forgot your password?", "Enter the email you signed up with and we will send you a link to reset it.", "Send reset link"],
  reset: ["Set a new password", "Choose a new password for your Jobtrack account.", "Update password"],
};

function CallbackMessage() {
  const params = useSearchParams();
  if (params.has("authError")) {
    return <p role="alert" className="mb-5 rounded-lg bg-red-50 p-3 text-sm text-red-800">This sign-in or email link could not be verified. Try again or request a fresh reset link.</p>;
  }
  if (params.has("passwordUpdated")) {
    return <p role="status" className="mb-5 rounded-lg bg-teal-50 p-3 text-sm text-teal-900">Password updated. Log in with your new password.</p>;
  }
  return null;
}

export default function AuthScreen({ mode }: { mode: Mode }) {
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [title, description, submitLabel] = copy[mode];
  const showSocial = mode === "login" || mode === "register";
  const inputClass = showSocial
    ? "h-16 w-full rounded-2xl border border-transparent bg-white px-5 text-base outline-none placeholder:text-slate-500 focus:border-teal-700 focus:ring-2 focus:ring-teal-700/20"
    : fields;
  const termsUrl = process.env.NEXT_PUBLIC_TERMS_URL;
  const privacyUrl = process.env.NEXT_PUBLIC_PRIVACY_URL;

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await action();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  function startOAuth(provider: "google" | "apple") {
    return run(async () => {
      const { error } = await createClient().auth.signInWithOAuth({
        provider,
        options: { redirectTo: new URL("/auth/callback", window.location.origin).href },
      });
      if (error) throw error;
    });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const email = String(fields.get("email") ?? "").trim();
    const password = String(fields.get("password") ?? "");
    const fullName = String(fields.get("fullName") ?? "").trim();

    return run(async () => {
      const { auth } = createClient();
      const callback = new URL("/auth/callback", window.location.origin);

      switch (mode) {
        case "login": {
          const { error } = await auth.signInWithPassword({ email, password });
          if (error) throw error;
          window.location.replace("/");
          break;
        }
        case "register": {
          if (!fullName) throw new Error("Enter your full name.");
          const { data, error } = await auth.signUp({
            email, password,
            options: { data: { full_name: fullName }, emailRedirectTo: callback.href },
          });
          if (error) throw error;
          if (data.session) window.location.replace("/");
          else setMessage("Check your email for a confirmation link, then log in.");
          break;
        }
        case "forgot": {
          callback.searchParams.set("next", "/reset-password");
          const { error } = await auth.resetPasswordForEmail(email, { redirectTo: callback.href });
          if (error) throw error;
          setMessage("If an account exists for that email, a reset link is on its way. Open it in this browser.");
          break;
        }
        case "reset": {
          const { error } = await auth.updateUser({ password });
          if (error) throw error;
          const { error: signOutError } = await auth.signOut({ scope: "local" });
          if (signOutError) {
            setMessage("Password updated. You can return to your dashboard.");
            return;
          }
          window.location.replace("/login?passwordUpdated=1");
          break;
        }
      }
    });
  }

  return (
    <main data-auth-screen className="grid min-h-dvh flex-1 bg-[#f5f4f1] font-sans text-[#1b1e20] lg:grid-cols-[48fr_52fr]">
      <aside className="flex flex-col justify-between gap-16 bg-[#1b1d1e] px-6 py-5 text-white lg:p-12">
        <div className="flex items-center gap-2.5 text-[22px] font-bold">
          <span aria-hidden="true" className="grid size-[30px] place-items-center rounded-[9px] bg-[#61b4ac] text-[#1b1d1e]">✓</span>
          Jobtrack
        </div>
        <div className="hidden max-w-[460px] lg:block">
          <p className="text-[40px] font-bold leading-[1.1] tracking-tight">Every application, in one calm place.</p>
          <p className="mt-3 text-[#d2cec6]">Track roles, interviews, contacts and documents, from the first save to the final offer.</p>
          <div className="mt-8 rounded-2xl border border-[#3c3f42] bg-[#252729] p-5">
            <p className="mb-3 text-sm font-semibold text-[#d2cec6]">Pipeline <span className="sr-only">example</span></p>
            <ul className="space-y-3 text-sm">
              {pipeline.map(({ stage, count, color }) => (
                <li key={stage} className="grid grid-cols-[84px_1fr_24px] items-center gap-3">
                  <span>{stage}</span>
                  <span aria-hidden="true" className={`h-3 rounded ${color}`} style={{ width: `${count / 17 * 100}%` }} />
                  <span className="text-right font-semibold">{count}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </aside>
      <div className={`flex items-center justify-center px-6 py-10 sm:py-14${showSocial ? " bg-[#eff2f6]" : ""}`}>
        <div className="w-full max-w-[400px]">
          {!showSocial && <Link href="/login" className={`mb-8 inline-block text-sm ${link}`}>‹ &nbsp; Back to log in</Link>}
          <h1 className="text-[32px] font-bold leading-tight tracking-tight">{title}</h1>
          <p className="mb-6 mt-1 text-[#555d64]">{description}</p>
          {mode === "login" && <Suspense><CallbackMessage /></Suspense>}
          <form onSubmit={submit} className={showSocial ? "space-y-5" : "space-y-4"}>
            {mode === "register" && (
              <label className="block space-y-1.5 text-sm font-medium">
                <span className="sr-only">Full name</span>
                <input name="fullName" autoComplete="name" placeholder="Name" required className={inputClass} />
              </label>
            )}
            {mode !== "reset" && (
              <label className="block space-y-1.5 text-sm font-medium">
                <span className={showSocial ? "sr-only" : undefined}>Email</span>
                <input type="email" name="email" autoComplete="email" placeholder={showSocial ? "Email" : "you@example.com"} required className={inputClass} />
              </label>
            )}
            {mode !== "forgot" && (
              <div className="space-y-1.5">
                <label htmlFor="auth-password" className={showSocial ? "sr-only" : "block text-sm font-medium"}>{mode === "reset" ? "New password" : "Password"}</label>
                <div className="relative">
                  <input id="auth-password" name="password" type={visible ? "text" : "password"}
                    autoComplete={mode === "login" ? "current-password" : "new-password"}
                    minLength={mode === "login" ? undefined : 8} required
                    aria-describedby={mode === "login" ? undefined : "password-hint"}
                    placeholder={showSocial ? "Password" : "Create a password"} className={`${inputClass} pr-16`} />
                  <button type="button" onClick={() => setVisible(!visible)} aria-controls="auth-password"
                    aria-label={visible ? "Hide password" : "Show password"}
                    className={`absolute inset-y-0 right-0 flex items-center px-5 text-sm ${link}`}>
                    {showSocial ? (visible ? <EyeIcon /> : <EyeOffIcon />) : (visible ? "Hide" : "Show")}
                  </button>
                </div>
                {mode !== "login" && <p id="password-hint" className="text-sm text-[#555d64]">Use at least 8 characters.</p>}
              </div>
            )}
            {mode === "login" && <div className="flex justify-end pt-2 text-sm"><Link href="/forgot-password" className={link}>Forgot password?</Link></div>}
            {mode === "register" && termsUrl && privacyUrl && (
              <div className="flex items-start gap-2 pt-2 text-sm">
                <input id="auth-terms" type="checkbox" required className="mt-0.5 size-4 accent-teal-800" />
                <div><label htmlFor="auth-terms">I agree to the </label><a href={termsUrl} target="_blank" rel="noreferrer" className={link}>Terms of Service</a> and <a href={privacyUrl} target="_blank" rel="noreferrer" className={link}>Privacy Policy</a>.</div>
              </div>
            )}
            {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
            {message && <p role="status" className="rounded-lg bg-teal-50 p-3 text-sm text-teal-900">{message}</p>}
            <button type="submit" disabled={busy} className={`w-full bg-[#106d65] px-4 font-semibold text-white hover:bg-[#095b54] disabled:opacity-60 ${showSocial ? "min-h-16 rounded-2xl shadow-lg shadow-teal-900/15" : "min-h-12 rounded-xl"}`}>
              {busy ? "Please wait…" : submitLabel}
            </button>
          </form>
          {showSocial && (
            <>
              <p className="mt-4 text-sm text-[#555d64]">
                {mode === "login" ? <>New to Jobtrack? <Link href="/register" className={link}>Create an account</Link></> : <>Already have an account? <Link href="/login" className={link}>Log in</Link></>}
              </p>
              <div role="group" aria-label="Social sign-in" className="mt-8 flex justify-center gap-4">
                <button type="button" aria-label="Continue with Google" disabled={busy} onClick={() => startOAuth("google")} className={socialButton}>
                  <GoogleIcon />
                </button>
                <button type="button" aria-label="Continue with Apple" disabled={busy} onClick={() => startOAuth("apple")} className={socialButton}>
                  <AppleIcon />
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
