"use client";

import {useActionState} from "react";
import {Checkbox} from "@/components/ui/checkbox";
import {deleteCaApplicationAction} from "./actions";

export function CaDeleteForm({id,reference,referrals,award}:{id:string;reference:string;referrals:number;award:string|null}) {
  const [state,action,pending]=useActionState(deleteCaApplicationAction,{ok:false,message:""});
  return <form action={action} onSubmit={event=>{if(!window.confirm(`Delete Campus Ambassador application ${reference}? This cannot be undone.`))event.preventDefault();}} className="rounded-2xl border border-red-400/70 p-5 sm:p-6">
    <h2 className="text-lg font-bold">Delete CA application</h2>
    <p className="mt-2 text-sm">This removes the application, private photo and {award?`${award} award`:"any linked award"}. {referrals} referred participant registration{referrals===1?"":"s"} will remain, but their CA referral link will be cleared.</p>
    <input type="hidden" name="id" value={id}/><input type="hidden" name="reference" value={reference}/>
    <div className="mt-4 flex flex-col items-start gap-4">
      <label className="checkbox-choice flex max-w-full items-center gap-3 rounded-xl border border-surface-border px-3 py-2"><Checkbox name="confirmed" required/><span className="min-w-0">I understand this permanently deletes the CA application.</span></label>
      <button disabled={pending} className="min-h-11 rounded-xl border border-red-600 px-4 font-bold text-red-700 hover:bg-red-50 disabled:opacity-50">{pending?"Deleting…":"Delete CA application"}</button>
    </div>
    {state.message&&<p role="alert" className="mt-3 text-sm text-red-700">{state.message}</p>}
  </form>;
}
