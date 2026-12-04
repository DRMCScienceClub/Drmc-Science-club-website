"use client";

import {useActionState} from "react";
import Link from "next/link";
import {deleteCmsRecordAction,type CmsDeleteResult} from "@/app/admin/actions";
import {ConfirmSubmitButton} from "./confirm-submit-button";

const initial:CmsDeleteResult={ok:false,message:""};
export function DeleteCmsRecordForm({resource,id,title}:{resource:string;id:string;title:string}) {
  const [state,action,pending]=useActionState(deleteCmsRecordAction,initial);
  return <form action={action} className="max-w-xs">
    <input type="hidden" name="resource" value={resource}/><input type="hidden" name="id" value={id}/>
    <ConfirmSubmitButton disabled={pending} message={`Permanently delete “${title}”? This cannot be undone.`} className="min-h-9 rounded-lg border border-red-200 px-3 text-xs font-extrabold text-red-700 hover:bg-red-50 disabled:opacity-50">{pending?"Deleting…":"Delete"}</ConfirmSubmitButton>
    {!state.ok&&state.message&&<p role="alert" className="mt-2 text-xs font-semibold text-red-700">{state.message}{state.blocked&&<> <Link href="/admin/participants" className="underline">Open Participants</Link></>}</p>}
  </form>;
}
