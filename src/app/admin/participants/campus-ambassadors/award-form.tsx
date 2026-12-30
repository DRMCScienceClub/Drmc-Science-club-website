"use client";

import {useActionState} from "react";
import {Checkbox} from "@/components/ui/checkbox";
import {saveCaAwardAction} from "./actions";

export function CaAwardForm({id,emailVerified,award,published}:{id:string;emailVerified:boolean;award:string;published:boolean}) {
  const [state,action,busy]=useActionState(saveCaAwardAction,{ok:false,message:""});
  return <form action={action} className="space-y-4 rounded-2xl border border-surface-border p-5">
    <div><h2 className="text-lg font-bold">CA result</h2><p className="mt-1 text-sm text-slate-600">Choose an award for this applicant. Published CA results appear beside the festival’s participant results.</p></div>
    <input type="hidden" name="id" value={id}/>
    <label className="block font-semibold">Award or position<input name="award" defaultValue={award} maxLength={120} placeholder="e.g. Best Campus Ambassador or Honorary Mention" className="mt-1 block min-h-11 w-full rounded-xl border border-surface-border bg-surface px-3 font-normal"/></label>
    <label className="flex min-h-11 items-center gap-3"><Checkbox name="published" defaultChecked={published} disabled={!emailVerified}/> Publish this CA result</label>
    {!emailVerified&&<p className="text-sm text-slate-600">The applicant must verify their email before this result can be published.</p>}
    <button disabled={busy} className="min-h-11 rounded-xl bg-science-700 px-5 font-bold text-white disabled:opacity-50">{busy?"Saving…":"Save CA result"}</button>
    <p className="text-xs text-slate-600">Clear the award name and save to remove this CA result.</p>
    {state.message&&<p role="status" className={state.ok?"text-teal-700":"text-red-700"}>{state.message}</p>}
  </form>;
}
