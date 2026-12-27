"use client";

import { Checkbox } from "@/components/ui/checkbox";
import {useState,type FormEvent} from "react";
import {Select} from "@/components/ui/select";
import type {FestivalChoice} from "../../registration-sheets/options";
import {registrationClasses,categoriesForClass,projectTypesForGrade} from "@/lib/segment-registration";
import {contactPhoneHint,normalizeContactPhone} from "@/lib/registration-phone";
import {cancelPlace,review,transcribe,updatePhone} from "./actions";

const field="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2";
const button="rounded-lg bg-navy-950 px-4 py-2 font-bold text-white disabled:opacity-50";
type Result={message:string;duplicate?:boolean;saved?:boolean};
function useOperation(action:(data:FormData)=>Promise<Result>) {
  const [result,setResult]=useState<Result>({message:""});
  const [busy,setBusy]=useState(false);
  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(busy) return;
    const data=new FormData(event.currentTarget);
    setBusy(true);
    try {setResult(await action(data));}
    catch {setResult({message:"Unable to confirm the save. Reload and check before retrying."});}
    finally {setBusy(false);}
  }
  return {result,busy,submit,clear:()=>setResult({message:""})};
}
export function PaperForm({festivals}:{festivals:FestivalChoice[]}) {
  const [id,setId]=useState(festivals[0]?.id);
  const [segmentSlug,setSegmentSlug]=useState("");
  const [grade,setGrade]=useState("");
  const [category,setCategory]=useState("");
  const [projectType,setProjectType]=useState("");
  const festival=festivals.find(f=>f.id===id);
  const segment=festival?.segments.find(s=>s.slug===segmentSlug)??festival?.segments[0];
  const operation=useOperation(transcribe);
  if(!festival) return <p>Add a festival with segments to enter a paper registration.</p>;
  return <form onSubmit={operation.submit} onChange={operation.clear} className="grid max-w-3xl gap-4">
    <label>Festival<Select name="festival" value={id} onChange={e=>{setId(e.target.value);setSegmentSlug("");setGrade("");setCategory("");setProjectType("")}}>{festivals.map(f=><option key={f.id} value={f.id}>{f.title}</option>)}</Select></label>
    {festival.segments.length ? <label>Segment<Select key={id} name="segment" value={segment?.slug} onChange={e=>{setSegmentSlug(e.target.value);setGrade("");setCategory("");setProjectType("")}}>{festival.segments.map(s=><option key={s.slug} value={s.slug}>{s.title}</option>)}</Select></label>:<p>This festival has no segments.</p>}
    <p className="text-sm">Fields marked <span className="font-bold text-red-600">*</span> are required.</p>
    <label>Participant name <span className="text-red-600">*</span><input className={field} name="name" required minLength={2} maxLength={120}/></label>
    <label>Institution <span className="text-red-600">*</span><input className={field} name="institution" required minLength={2} maxLength={180}/></label>
    <label>Email <span className="text-red-600">*</span><input className={field} type="email" name="email" required maxLength={254}/></label>
    <label>Contact phone number <span className="text-red-600">*</span><input className={field} type="tel" name="phone" required autoComplete="tel" inputMode="tel" maxLength={24} onInvalid={e=>e.currentTarget.setCustomValidity("Enter a contact phone number.")} onInput={e=>e.currentTarget.setCustomValidity("")}/><span className="mt-1 block text-sm text-slate-500">{contactPhoneHint}</span></label>
    <label>Class / grade<Select name="grade" value={grade} onChange={e=>{const nextGrade=e.target.value;setGrade(nextGrade);setCategory(segment?categoriesForClass(segment,nextGrade)[0]??"":"");setProjectType("")}} required><option value="">Select class</option>{registrationClasses.filter(c=>segment?.eligibleClasses.includes(c)).map(c=><option key={c} value={c}>{c==="University"?c:`Class ${c}`}</option>)}</Select></label>
    {(()=>{const choices=segment?categoriesForClass(segment,grade):[];const selected=choices.find(choice=>choice===category)??choices[0]??"";return <label>Category{choices.length>1?<Select name="category" value={selected} onChange={e=>setCategory(e.target.value)} required><option value="">Select category</option>{choices.map(choice=><option key={choice} value={choice}>{choice}</option>)}</Select>:<><input type="hidden" name="category" value={selected}/><span className="mt-1 block min-h-11 rounded-lg border border-surface-border px-3 py-3">{selected||"Select a class"}</span></>}</label>})()}
    {segment?.registrationKind==="project-display" && <label>Project type{projectTypesForGrade(grade,segment.registrationKind).length>0?<Select name="projectType" value={projectType} onChange={e=>setProjectType(e.target.value)} required><option value="">Select project type</option>{projectTypesForGrade(grade,segment.registrationKind).map(type=><option key={type} value={type}>{type}</option>)}</Select>:<span className="mt-1 block text-sm">No project type for this class.</span>}</label>}
    <label>Team (optional)<input className={field} name="team" maxLength={100}/></label>
    <label>Sheet reference (printed in footer)<input className={field} name="sheet" required pattern="[a-fA-F0-9]{8}" maxLength={8}/></label>
    <label>Printed row serial (SL)<input className={field} name="serial" type="number" min={1} max={1000500} required/></label>
    {operation.result.duplicate && <label className="checkbox-choice"><Checkbox name="confirm" required onChange={e=>e.stopPropagation()}/> I checked the matching entry and this is a different participant.</label>}
    <button className={button} disabled={operation.busy||operation.result.saved||!festival.segments.length||!segment?.eligibleClasses.length}>Save paper registration</button>
    <p role="status">{operation.result.message}</p>
  </form>;
}
export function ContactPhoneForm({id,phone}:{id:string;phone:string|null}) {
  const operation=useOperation(updatePhone);
  const [value,setValue]=useState(phone??"");
  const valid=!!normalizeContactPhone(value);
  return <form onSubmit={operation.submit} className="grid w-full min-w-0 content-start gap-3 rounded-2xl border border-surface-border p-5">
    <h2 className="text-lg font-bold">Registration contact</h2>
    <input type="hidden" name="id" value={id}/>
    <label>Contact phone number <span className="text-red-600">*</span><input className={field} type="tel" name="phone" value={value} onChange={e=>setValue(e.target.value)} required autoComplete="tel" inputMode="tel" maxLength={24}/><span className="mt-1 block text-sm text-slate-500">{contactPhoneHint}</span></label>
    <button className={button} disabled={operation.busy||!valid}>Save contact number</button>
    <p role="status">{operation.result.message}</p>
  </form>;
}
export function AttendanceForm({id,attendance,revision,remarks}:{id:string;attendance:string;revision:number;remarks:string}) {
  const operation=useOperation(review);
  return <form onSubmit={operation.submit} className="grid w-full min-w-0 content-start gap-4 rounded-2xl border border-surface-border p-5">
    <input type="hidden" name="id" value={id}/><input type="hidden" name="revision" value={revision}/>
    <label>Attendance<Select name="attendance" defaultValue={attendance}>{["unmarked","present","absent"].map(v=><option key={v} value={v}>{v}</option>)}</Select></label>
    <label>Internal remarks<textarea className={field} name="remarks" defaultValue={remarks} maxLength={1000} rows={3}/></label>
    <button className={button} disabled={operation.busy}>Save attendance and remarks</button><p role="status">{operation.result.message}</p>
  </form>;
}

export function CancelPlaceForm({id}:{id:string}){
  const operation=useOperation(cancelPlace);
  return <form onSubmit={operation.submit} className="grid w-full min-w-0 gap-4 rounded-2xl border border-red-400/70 p-5 sm:p-6 xl:col-span-2 xl:grid-cols-[minmax(0,1fr)_minmax(22rem,0.9fr)] xl:items-center">
    <div className="min-w-0 space-y-2">
      <h2 className="font-bold">Cancel this registration</h2>
      <p className="max-w-3xl text-sm">For a team, this cancels the entire team and releases each member’s email for this segment. The records remain in the directory.</p>
    </div>
    <input type="hidden" name="id" value={id}/>
    <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center xl:justify-end">
      <label className="checkbox-choice min-w-0 flex-1"><Checkbox name="confirm" required/> <span>I understand this cancels the place.</span></label>
      <button disabled={operation.busy||operation.result.saved} className="min-h-11 shrink-0 rounded-lg border border-red-500 px-4 py-2 font-bold text-red-300 transition-colors hover:bg-red-950/40 hover:text-red-200 disabled:cursor-not-allowed disabled:opacity-50">{operation.busy?"Cancelling…":operation.result.saved?"Registration cancelled":"Cancel registration"}</button>
    </div>
    <p role="status" className="text-sm xl:col-span-2">{operation.result.message}</p>
  </form>;
}
