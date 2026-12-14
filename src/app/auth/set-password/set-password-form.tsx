"use client";

import { useActionState } from "react";
import Link from "next/link";
import {
  setInvitedAdministratorPasswordAction,
  type SetPasswordFormState,
} from "@/app/auth/set-password/actions";
import { PasswordField } from "@/components/ui/password-field";

const initialState: SetPasswordFormState = {};
export function SetPasswordForm({ invitationId }: { invitationId: string }) {
  const [state, action, pending] = useActionState(setInvitedAdministratorPasswordAction, initialState);

  return (
    <form action={action} className="mt-7 space-y-5">
      <input type="hidden" name="invitation" value={invitationId} />
      <div>
        <PasswordField name="password" label="Create password" disabled={pending} />
        <span className="mt-1.5 block text-xs font-normal leading-5 text-slate-500">Use at least 8 characters and a password you do not use elsewhere.</span>
        {state.fieldErrors?.password?.map((error) => <span key={error} className="mt-1.5 block text-xs text-red-700">{error}</span>)}
      </div>
      <div>
        <PasswordField name="confirm_password" label="Confirm password" disabled={pending} />
        {state.fieldErrors?.confirm_password?.map((error) => <span key={error} className="mt-1.5 block text-xs text-red-700">{error}</span>)}
      </div>
      {state.message && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-bold leading-6 text-red-900">{state.message} <Link href="/contact" className="underline underline-offset-2">Request a new invitation</Link> from the club if needed.</p>}
      <button disabled={pending} className="min-h-12 w-full rounded-xl bg-navy-950 px-5 text-sm font-extrabold text-white transition hover:bg-navy-800 disabled:cursor-wait disabled:bg-slate-400">
        {pending ? "Saving password…" : "Save password and continue"}
      </button>
    </form>
  );
}
