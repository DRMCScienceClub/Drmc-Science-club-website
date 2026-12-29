"use client";

import {useActionState,useEffect,useState} from "react";
import Image from "next/image";
import {CaResendForm} from "@/app/(public)/festival-registration/ca/resend-form";
import {submitCaApplication,type CaSubmissionState} from "./actions";

const initial:CaSubmissionState={ok:false,message:""};
const field="mt-1.5 block min-h-11 w-full rounded-xl border border-surface-border bg-surface px-3 py-2 text-navy-950 outline-none transition-colors focus-visible:border-teal-500 focus-visible:ring-2 focus-visible:ring-teal-500/30";
const required=<span aria-hidden="true" className="font-bold text-red-600"> *</span>;
export function CaApplicationForm({festival}:{festival:string}) {
  const [state,action,pending]=useActionState(submitCaApplication,initial);
  const [preview,setPreview]=useState("");
  useEffect(()=>()=>{if(preview)URL.revokeObjectURL(preview);},[preview]);
  if(state.ok) return <div role="status" className="surface-card rounded-2xl border border-surface-border p-6 text-center"><h2 className="text-xl font-bold">Application saved — verify your email</h2><p className="mt-3">{state.message}</p><p className="mt-3 font-mono font-bold">{state.reference}</p><p className="mt-3 text-sm">{state.emailDelivery==="accepted"?"The email provider accepted the verification request. Check your inbox or spam folder; inbox delivery is not guaranteed.":"We couldn't confirm that your verification email was sent. Your details remain pending; request another email below."}</p><p className="mt-4 text-sm">Your registration remains pending until you verify your email. Your QR code will then become available for ID card pickup at the festival desk.</p>{state.reference&&<CaResendForm reference={state.reference} email={state.email}/>}</div>;
  return <form action={action} className="surface-card space-y-6 rounded-3xl border border-surface-border p-5 shadow-card sm:p-8">
    <input type="hidden" name="festival" value={festival}/>
    <p className="text-sm text-slate-600">Fields marked <span className="font-bold text-red-600">*</span> are required. Your photo and answers are visible only to authorized festival administrators.</p>
    <div className="grid gap-4 sm:grid-cols-2">
      <label>Full name{required}<input className={field} name="name" required minLength={2} maxLength={120} autoComplete="name"/></label>
      <label>School or college name{required}<input className={field} name="institution" required minLength={2} maxLength={180} autoComplete="organization"/></label>
      <label>Email{required}<input className={field} name="email" type="email" required autoComplete="email"/></label>
      <label>Phone number (WhatsApp){required}<input className={field} name="phone" type="tel" required inputMode="tel" autoComplete="tel"/></label>
      <label className="sm:col-span-2">Facebook profile link{required}<input className={field} name="facebookUrl" type="url" required placeholder="https://www.facebook.com/…"/></label>
    </div>
    <fieldset className="rounded-2xl border border-surface-border p-4"><legend className="px-2 font-semibold">Have you been a Campus Ambassador before?{required}</legend><div className="mt-2 grid gap-2 sm:grid-cols-2"><label className="checkbox-choice"><input className="ui-checkbox" type="radio" name="previousAmbassador" value="yes" required/> Yes</label><label className="checkbox-choice"><input className="ui-checkbox" type="radio" name="previousAmbassador" value="no" required/> No</label></div></fieldset>
    <fieldset className="rounded-2xl border border-surface-border p-4"><legend className="px-2 font-semibold">Can you promote this event on your campus?{required}</legend><div className="mt-2 grid gap-2 sm:grid-cols-2"><label className="checkbox-choice"><input className="ui-checkbox" type="radio" name="willingToPromote" value="yes" required/> Yes</label><label className="checkbox-choice"><input className="ui-checkbox" type="radio" name="willingToPromote" value="no" required/> No</label></div></fieldset>
    <label className="block">Why do you want to be a Campus Ambassador?{required}<textarea className={`${field} min-h-28`} name="motivation" required minLength={15} maxLength={3000}/></label>
    <label className="block rounded-2xl border border-dashed border-surface-border p-4 font-semibold">Applicant photo for the CA ID card{required}<input className="mt-3 block min-h-11 w-full max-w-full cursor-pointer rounded-xl border border-surface-border bg-surface p-2 text-sm font-normal file:mr-3 file:cursor-pointer file:rounded-lg file:border-0 file:bg-science-700 file:px-3 file:py-2 file:font-bold file:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-500" name="photo" type="file" accept="image/jpeg,image/png,image/webp,image/avif" required onChange={event=>{const file=event.target.files?.[0];setPreview(file?URL.createObjectURL(file):"");}}/><span className="mt-2 block text-xs font-normal text-slate-600">JPEG, PNG, WebP or AVIF · maximum 1 MB</span></label>
    {preview&&<div className="size-32 overflow-hidden rounded-xl border border-surface-border"><Image unoptimized src={preview} alt="Selected applicant photo preview" width={128} height={128} className="size-full object-cover"/></div>}
    {state.message&&<p role="alert" className="font-semibold text-red-700">{state.message}</p>}
    <button disabled={pending} className="min-h-11 rounded-xl bg-science-700 px-6 py-2 font-bold text-white disabled:opacity-50">{pending?"Submitting…":"Submit CA application"}</button>
  </form>;
}
