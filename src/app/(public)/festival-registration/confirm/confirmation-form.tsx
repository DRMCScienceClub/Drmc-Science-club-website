"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { ConfirmationContext } from "@/lib/registration-confirmation";
import { getConfirmation, resendConfirmationCode, verifyAndConfirmRegistration } from "../confirmation-actions";

function dhaka(value:string|null) {
  return value?new Date(value).toLocaleString("en-BD",{timeZone:"Asia/Dhaka",dateStyle:"medium",timeStyle:"short"})+" (Dhaka time)":"Not available";
}
export function ConfirmationForm({reference,initial,localTest=false}:{reference:string;initial:ConfirmationContext;localTest?:boolean}) {
  const [context,setContext]=useState(initial),[code,setCode]=useState(""),[busy,setBusy]=useState(false);
  const [message,setMessage]=useState(""),[confirmed,setConfirmed]=useState(false),[alreadyRegistered,setAlreadyRegistered]=useState(false);
  const [now,setNow]=useState(0);
  useEffect(()=>{const update=()=>setNow(Date.now());const timer=window.setInterval(update,1000);update();return()=>window.clearInterval(timer)},[]);
  const wait=now?Math.max(0,Math.ceil((new Date(context.resendAfter??0).getTime()-now)/1000)):0;
  const pending=(context.status==="registered"||context.status==="pending")&&context.verification==="pending";
  async function refresh(){const latest=await getConfirmation(reference);if(latest)setContext(latest);}
  async function resend(team=false){
    setBusy(true);setMessage("");
    try{const result=await resendConfirmationCode(reference,team);setMessage(result.message);if(result.context)setContext(result.context);}
    finally{setBusy(false);}
  }
  async function verify(){
    setBusy(true);setMessage("");
    try{
      const result=await verifyAndConfirmRegistration(reference,code);
      setMessage(result.message);
      if(result.state==="confirmed"){
        setConfirmed(true);
      }
      if(result.state==="already_registered") setAlreadyRegistered(true);
      await refresh();
    }finally{setBusy(false);}
  }
  return <section className="surface-card space-y-6 rounded-2xl border border-surface-border p-6 sm:p-8">
    <div className="space-y-2"><h2 className="text-xl font-bold">{context.festival} · {context.segment}</h2>{context.number?<p>Registration No.: <strong>{context.number}</strong></p>:<p>A registration number will be assigned after verification.</p>}{context.team&&<p>Team/project: <strong>{context.team}</strong></p>}</div>
    {context.memberCount>1&&<p className="rounded-xl border border-surface-border p-4">Each team member receives a separate code and must confirm independently. Your code confirms only your own place.</p>}
    <div className="space-y-1 text-sm"><p>Confirm your participation by: <strong>{dhaka(context.participationDeadline)}</strong></p>{pending&&context.codeExpiry&&<p>Code expires: <strong>{dhaka(context.codeExpiry)}</strong></p>}</div>
    {pending&&context.verification==="pending"&&<p role="status" className="rounded-xl border border-surface-border p-4">{message||(localTest?(context.codeExpiry?"Local test code: 000000. No email was sent.":"Request a local test code to continue. No email will be sent."):(context.codeExpiry?"Check your inbox or spam folder for the six-digit verification code.":"Request a verification code to continue."))}</p>}
    {pending?<>
      <form onSubmit={event=>{event.preventDefault();void verify();}} className="space-y-4">
        <label className="block font-semibold">Six-digit verification code<input className="mt-2 block w-full rounded-xl border border-surface-border p-3" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required value={code} onChange={event=>setCode(event.target.value)}/></label>
        <p className="text-sm">By continuing, you confirm that you want to participate in this registration.</p>
        <button disabled={busy} className="rounded-xl bg-navy-950 px-5 py-3 font-bold text-white disabled:opacity-50">{busy?"Checking…":"Verify and confirm participation"}</button>
      </form>
      <div className="flex flex-wrap gap-4"><button type="button" disabled={busy||wait>0} onClick={()=>void resend()} className="font-bold text-science-700 underline disabled:opacity-50">{wait>0?`Resend code in ${wait}s`:"Resend code"}</button>{context.isLeader&&context.memberCount>1&&!context.teamReady&&<button type="button" disabled={busy} onClick={()=>void resend(true)} className="font-bold text-science-700 underline">Retry team emails</button>}</div>
    </>:context.verification==="verified"?<div className="space-y-3"><h3 className="text-lg font-bold">{context.number?"Your participation is confirmed":"Your email is verified — waiting for other team members"}</h3>{context.isLeader&&!context.teamReady&&<button type="button" disabled={busy} onClick={()=>void resend(true)} className="block font-bold text-science-700 underline">Retry sending team emails</button>}{confirmed&&context.number&&<Link className="inline-block font-bold text-science-700 underline" href={`/festival-registration/card/${encodeURIComponent(context.number)}`}>View and print card</Link>}{!confirmed&&context.number&&<Link className="inline-block font-bold text-science-700 underline" href="/festival-registration">Find your registration card</Link>}</div>:<p>This pending request has expired. Submit the form again to start a new attempt.</p>}
    {message&&!(pending&&context.verification==="pending")&&<p role="status" className="rounded-xl border border-surface-border p-3">{message}</p>}
    {alreadyRegistered&&<Link className="inline-block font-bold text-science-700 underline" href="/festival-registration">Find your existing registration</Link>}
  </section>;
}
