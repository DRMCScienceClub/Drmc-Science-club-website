"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { ResetPasswordForm } from "./reset-password-form";
export function RecoverySession() {
  const [status, setStatus] = useState<"checking" | "ready" | "invalid">("checking");
  useEffect(() => {
    let active = true;
    async function check() {
      const auth = createSupabaseBrowserClient().auth;
      const hash = new URLSearchParams(window.location.hash.slice(1));
      const code = new URLSearchParams(window.location.search).get("code");
      const token = hash.get("access_token");
      const refresh = hash.get("refresh_token");
      window.history.replaceState({}, "", window.location.pathname);
      const result = token && refresh ? await auth.setSession({ access_token: token, refresh_token: refresh })
        : code ? await auth.exchangeCodeForSession(code) : { error: new Error("Missing recovery session") };
      if (active) setStatus(result.error ? "invalid" : "ready");
    }
    void check();
    return () => { active = false; };
  }, []);
  if (status === "checking") return <p role="status" className="mt-5 text-slate-600">Checking your reset link…</p>;
  if (status === "invalid") return <p role="alert" className="mt-5 text-red-700">This reset link is invalid or expired. <Link className="underline" href="/admin/forgot-password">Request a new link</Link>.</p>;
  return <ResetPasswordForm />;
}
