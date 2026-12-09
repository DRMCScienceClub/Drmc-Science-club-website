"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { ConfirmationContext } from "@/lib/registration-confirmation";
import { getLookupRows } from "../actions";
import { getConfirmation, resendConfirmationCode, verifyAndConfirmRegistration } from "../confirmation-actions";

type CardRow={id:string;verification:string;teamReady:boolean};
function dhaka(value:string|null) {
  return value?new Date(value).toLocaleString("en-BD",{timeZone:"Asia/Dhaka",dateStyle:"medium",timeStyle:"short"})+" (Dhaka time)":"Not available";
}
export function ConfirmationForm({reference,initial}:{reference:string;initial:ConfirmationContext}) {
  const [context,setContext]=useState(initial),[code,setCode]=useState(""),[busy,setBusy]=useState(false);
  const [message,setMessage]=useState(""),[confirmed,setConfirmed]=useState(false);
  const [card,setCard]=useState<CardRow|null>(null),[now,setNow]=useState(0);
  useEffect(()=>{const update=()=>setNow(Date.now());const timer=window.setInterval(update,1000);update();return()=>window.clearInterval(timer)},[]);
  const wait=now?Math.max(0,Math.ceil((new Date(context.resendAfter??0).getTime()-now)/1000)):0;
  const pending=context.status==="registered"&&context.verification==="pending";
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
        const found=await getLookupRows(context.number);
        setCard((found.rows as CardRow[]).find(row=>row.verification==="verified")??null);
      }
      await refresh();
    }finally{setBusy(false);}
  }
  return <section className="surface-card space-y-6 rounded-2xl border border-surface-border p-6 sm:p-8">
    <div className="space-y-2"><h2 className="text-xl font-bold">{context.festival} · {context.segment}</h2><p>Registration No.: <strong>{context.number}</strong></p>{context.team&&<p>Team/project: <strong>{context.team}</strong></p>}</div>
    {context.memberCount>1&&<p className="rounded-xl border border-surface-border p-4">Each team member receives a separate code and must confirm independently. Your code confirms only your own place.</p>}
    <div className="space-y-1 text-sm"><p>Participation deadline: <strong>{dhaka(context.participationDeadline)}</strong></p>{pending&&context.codeExpiry&&<p>Current code expires: <strong>{dhaka(context.codeExpiry)}</strong></p>}</div>
    {context.deliveryFailed>0&&pending&&<p role="status" className="rounded-xl border border-amber-500 p-4">Your registration was saved, but {context.deliveryFailed} team email{context.deliveryFailed===1?" was":"s were"} not accepted by the email provider. Retry sending below.</p>}
    {context.deliveryAccepted===0&&context.deliveryFailed===0&&pending&&<p role="status" className="rounded-xl border border-surface-border p-4">Your registration was saved. No verification email has been confirmed as accepted yet; request a code below.</p>}
    {context.deliveryAccepted>0&&pending&&<p className="text-sm">{context.deliveryAccepted} verification email{context.deliveryAccepted===1?" was":"s were"} accepted by the email provider. Check inbox and spam; acceptance does not guarantee delivery.</p>}
    {pending?<>
      <form onSubmit={event=>{event.preventDefault();void verify();}} className="space-y-4">
        <label className="block font-semibold">Six-digit verification code<input className="mt-2 block w-full rounded-xl border border-surface-border p-3" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required value={code} onChange={event=>setCode(event.target.value)}/></label>
        <p className="text-sm">By continuing, you confirm that you want to participate in this registration.</p>
        <button disabled={busy} className="rounded-xl bg-navy-950 px-5 py-3 font-bold text-white disabled:opacity-50">{busy?"Checking…":"Verify email and confirm my participation"}</button>
      </form>
      <div className="flex flex-wrap gap-4"><button type="button" disabled={busy||wait>0} onClick={()=>void resend()} className="font-bold text-science-700 underline disabled:opacity-50">{wait>0?`Resend code in ${wait}s`:"Resend code"}</button>{context.isLeader&&context.memberCount>1&&!context.teamReady&&<button type="button" disabled={busy} onClick={()=>void resend(true)} className="font-bold text-science-700 underline">Retry team emails</button>}</div>
    </>:context.verification==="verified"?<div className="space-y-3"><h3 className="text-lg font-bold">{context.teamReady?"Your participation is confirmed":"Your participation is confirmed — waiting for other members"}</h3>{context.isLeader&&!context.teamReady&&<button type="button" disabled={busy} onClick={()=>void resend(true)} className="block font-bold text-science-700 underline">Retry sending team emails</button>}{confirmed&&card?.teamReady&&<Link className="inline-block font-bold text-science-700 underline" href={`/festival-registration/card/${encodeURIComponent(card.id)}`}>View and print card</Link>}{!confirmed&&<Link className="inline-block font-bold text-science-700 underline" href="/festival-registration">Find my registration to access your card</Link>}</div>:<p>This registration can no longer be confirmed here. If the code expired but the participation deadline is still open, request another code from this page. Otherwise, contact the organizers.</p>}
    {message&&<p role="status" className="rounded-xl border border-surface-border p-3">{message}</p>}
  </section>;
}
