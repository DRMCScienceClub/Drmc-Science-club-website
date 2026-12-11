"use client";
import { useActionState } from "react";
import { resetPasswordAction } from "./actions";
import { PasswordField } from "@/components/ui/password-field";
export function ResetPasswordForm() {
  const [state, action, pending] = useActionState(resetPasswordAction, { message: "" });
  return <form action={action} className="mt-6 space-y-4"><PasswordField name="password" label="New password" disabled={pending} /><PasswordField name="confirm" label="Confirm password" disabled={pending} />{state.message && <p role="alert" className="text-sm text-red-700">{state.message}</p>}<button disabled={pending} className="min-h-12 w-full rounded-xl bg-navy-950 px-5 font-bold text-white">{pending ? "Saving…" : "Save new password"}</button></form>;
}
