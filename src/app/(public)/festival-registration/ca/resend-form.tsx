"use client";

import {useActionState} from "react";
import {resendCaVerification} from "./verification-actions";

export function CaResendForm({reference,email=""}:{reference:string;email?:string}) {
  const [state,action,pending]=useActionState(resendCaVerification,{ok:false,message:""});
  return <form action={action} className="mt-5 space-y-3 text-left">
    <input type="hidden" name="reference" value={reference}/>
    <label className="block text-sm font-semibold">Your application email<input name="email" type="email" defaultValue={email} required autoComplete="email" className="mt-1 block min-h-11 w-full rounded-xl border border-surface-border bg-surface px-3"/></label>
    <button disabled={pending} className="min-h-11 rounded-xl border border-surface-border px-4 font-bold disabled:opacity-50">{pending?"Sending…":"Resend verification email"}</button>
    {state.message&&<p role="status" className="text-sm">{state.message}</p>}
  </form>;
}
