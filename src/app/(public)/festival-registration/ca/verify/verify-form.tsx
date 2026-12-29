"use client";

import {useActionState} from "react";
import Link from "next/link";
import {confirmCaEmail} from "../verification-actions";

export function CaVerifyForm({reference,token}:{reference:string;token:string}) {
  const [state,action,pending]=useActionState(confirmCaEmail,{ok:false,message:""});
  return <section className="surface-card rounded-2xl border border-surface-border p-6 text-center">
    <h1 className="text-2xl font-bold">Verify your Campus Ambassador email</h1>
    <p className="mt-3">Confirm the email address used for your application.</p>
    {!state.ok&&<form action={action} className="mt-5"><input type="hidden" name="reference" value={reference}/><input type="hidden" name="token" value={token}/><button disabled={pending} className="min-h-11 rounded-xl bg-science-700 px-5 font-bold text-white disabled:opacity-50">{pending?"Verifying…":"Verify email"}</button></form>}
    {state.message&&<p role="status" className="mt-4">{state.message}</p>}
    <Link href={`/festival-registration/ca/${reference}`} className="mt-5 inline-block font-bold text-science-700 underline">{state.ok?"View my QR code":"View registration status"}</Link>
  </section>;
}
