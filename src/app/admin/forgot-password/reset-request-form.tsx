"use client";
import { useActionState } from "react";
import { requestPasswordResetAction } from "./actions";
export function ResetRequestForm() {
  const [state, action, pending] = useActionState(requestPasswordResetAction, { message: "" });
  return <form action={action} className="mt-6 space-y-4"><label className="block text-sm font-bold text-navy-900">Email address<input type="email" name="email" required autoComplete="email" className="mt-2 min-h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-navy-950" /></label><button disabled={pending} className="min-h-12 w-full rounded-xl bg-navy-950 px-5 font-bold text-white">{pending ? "Sending…" : "Send reset link"}</button>{state.message && <p role="status" className="rounded-xl border border-science-200 bg-science-50 p-4 text-sm text-science-900">{state.message}</p>}</form>;
}
