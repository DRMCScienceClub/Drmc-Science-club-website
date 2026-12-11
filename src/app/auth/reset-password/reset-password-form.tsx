"use client";
import { useActionState } from "react";
import { resetPasswordAction } from "./actions";
export function ResetPasswordForm() {
  const [state, action, pending] = useActionState(resetPasswordAction, { message: "" });
  return <form action={action} className="mt-6 space-y-4"><label className="block text-sm font-bold text-navy-900">New password<input type="password" name="password" required minLength={12} maxLength={128} autoComplete="new-password" className="mt-2 min-h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-navy-950" /></label><label className="block text-sm font-bold text-navy-900">Confirm password<input type="password" name="confirm" required minLength={12} maxLength={128} autoComplete="new-password" className="mt-2 min-h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-navy-950" /></label>{state.message && <p role="alert" className="text-sm text-red-700">{state.message}</p>}<button disabled={pending} className="min-h-12 w-full rounded-xl bg-navy-950 px-5 font-bold text-white">{pending ? "Saving…" : "Save new password"}</button></form>;
}
