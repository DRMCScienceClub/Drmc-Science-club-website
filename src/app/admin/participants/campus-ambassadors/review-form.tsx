"use client";

import {useActionState} from "react";
import {reviewCaAction} from "./actions";

export function CaReviewForm({id,status,note,emailVerified}:{id:string;status:string;note:string;emailVerified:boolean}) {
  const [state,action,pending]=useActionState(reviewCaAction,{ok:false,message:""});
  return <form action={action} className="space-y-4 rounded-2xl border border-surface-border p-5">
    <h2 className="text-lg font-bold">Review application</h2><input type="hidden" name="id" value={id}/>
    <label className="block">Status<select name="status" defaultValue={status} className="mt-1 block min-h-11 w-full rounded-xl border border-surface-border bg-surface px-3"><option value="pending">Pending</option><option value="in_review">In review</option><option value="approved" disabled={!emailVerified&&status!=="approved"}>Approved</option><option value="rejected">Rejected</option></select></label>
    {!emailVerified&&<p className="text-sm text-slate-600">Approval becomes available after the applicant verifies their email.</p>}
    <label className="block">Internal review note<textarea name="note" defaultValue={note} maxLength={1000} className="mt-1 block min-h-24 w-full rounded-xl border border-surface-border bg-surface p-3"/></label>
    <button disabled={pending} className="min-h-11 rounded-xl bg-science-700 px-5 font-bold text-white disabled:opacity-50">{pending?"Saving…":"Save review"}</button>
    {state.message&&<p role="status" className={state.ok?"text-teal-700":"text-red-700"}>{state.message}</p>}
  </form>;
}
