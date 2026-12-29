"use client";

import {useState} from "react";
import {caSettingsSchema,defaultCaSettings,type CaSettings} from "@/lib/campus-ambassador";
import {Checkbox} from "@/components/ui/checkbox";

export function CampusAmbassadorSettings({initialValue,errors}:{initialValue:string;errors?:string[]}) {
  const [settings,setSettings]=useState<CaSettings>(()=>{
    try{return caSettingsSchema.parse(JSON.parse(initialValue));}catch{return defaultCaSettings;}
  });
  const update=(changes:Partial<CaSettings>)=>setSettings(current=>({...current,...changes}));
  return <section className="md:col-span-2 rounded-2xl border admin-blue-inner p-4 sm:p-5">
    <textarea hidden readOnly name="campus_ambassador_json" value={JSON.stringify(settings)}/>
    <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-extrabold uppercase tracking-widest text-teal-600">Festival opportunity</p><h3 className="mt-1 text-xl font-extrabold">Campus Ambassador</h3><p className="mt-1 text-sm text-slate-600">This section appears on every published festival page, separate from competition segments.</p></div><span className="rounded-full border border-surface-border px-3 py-1 text-xs font-bold">{settings.open?"Applications open":"Not open yet"}</span></div>
    <div className="mt-5 grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
      <label className="min-w-0 text-sm font-bold">Section heading<input className="mt-2 block min-h-11 w-full rounded-xl border border-surface-border bg-surface px-3 font-normal" maxLength={100} value={settings.heading} onChange={event=>update({heading:event.target.value})}/></label>
      <label className="flex min-h-11 items-center gap-3 rounded-xl border border-surface-border bg-surface p-3 text-sm font-bold"><Checkbox checked={settings.open} onChange={event=>update({open:event.target.checked})}/> Open applications</label>
    </div>
    {errors?.map(error=><p key={error} className="mt-2 text-sm font-bold text-red-700">{error}</p>)}
  </section>;
}
