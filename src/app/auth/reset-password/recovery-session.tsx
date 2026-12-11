"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { ResetPasswordForm } from "./reset-password-form";
export function RecoverySession({ serverVerifiedEmail }: { serverVerifiedEmail: string | null }) {
  const [status, setStatus] = useState<"checking" | "ready" | "invalid">(serverVerifiedEmail ? "ready" : "checking");
  const [email, setEmail] = useState(serverVerifiedEmail);
  useEffect(() => {
    let active = true;
    async function check() {
      const auth = createSupabaseBrowserClient().auth;
      const hash = new URLSearchParams(window.location.hash.slice(1));
      const code = new URLSearchParams(window.location.search).get("code");
      const token = hash.get("access_token");
      const refresh = hash.get("refresh_token");
      window.history.replaceState({}, "", window.location.pathname);
      if (!token && !code && serverVerifiedEmail) return;
      const result = token && refresh ? await auth.setSession({ access_token: token, refresh_token: refresh })
        : code ? await auth.exchangeCodeForSession(code) : { error: new Error("Missing recovery session"), data: { user: null } };
      if (active) {
        setEmail(result.data?.user?.email ?? null);
        setStatus(result.error || !result.data?.user ? "invalid" : "ready");
      }
    }
    void check();
    return () => { active = false; };
  }, [serverVerifiedEmail]);
  if (status === "checking") return <p role="status" className="mt-5 text-slate-600">Checking your reset link…</p>;
  if (status === "invalid") return <p role="alert" className="mt-5 text-red-700">This reset link is invalid or expired. <Link className="underline" href="/admin/forgot-password">Request a new link</Link>.</p>;
  return <><p className="mt-3 text-sm text-slate-600">Resetting the password for <strong>{email}</strong>.</p><ResetPasswordForm /></>;
}
