"use client";

import {useRef,useState} from "react";
import {Select} from "@/components/ui/select";
import {duplicateTestRegistration} from "./test-actions";

export function TestDuplicateControl({id,name,onCreated,onBusyChange,disabled=false}:{id:string;name:string;disabled?:boolean;onCreated:(message:string)=>void;onBusyChange?:(busy:boolean)=>void}){
  const [open,setOpen]=useState(false),[copies,setCopies]=useState(20),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
  const lock=useRef(false),request=useRef<{id:string;copies:number}|null>(null);
  async function duplicate(){
    if(disabled||lock.current||!Number.isInteger(copies)||copies<1||copies>100)return;
    if(!window.confirm(`Create ${copies} additional TEST copies of ${name}? A team copy includes every member. No emails will be sent.`))return;
    lock.current=true;setBusy(true);onBusyChange?.(true);setMessage("");
    if(!request.current||request.current.copies!==copies)request.current={id:crypto.randomUUID(),copies};
    try{
      const result=await duplicateTestRegistration({id,copies,request:request.current.id});
      setMessage(result.message);
      if(result.created){request.current=null;setOpen(false);onCreated(result.message);}
    }catch{setMessage("Could not confirm this batch. Retry without changing the copy count to avoid creating another batch.");}
    finally{lock.current=false;setBusy(false);onBusyChange?.(false);}
  }
  return <div className="min-w-52 space-y-2">
    <button type="button" disabled={busy||disabled} aria-expanded={open} className="min-h-11 rounded-lg border border-surface-border px-3 py-2 font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-500 disabled:opacity-50" onClick={()=>{setOpen(!open);setMessage("");}}>Duplicate TEST…</button>
    {open&&<div className="space-y-3 rounded-xl border border-surface-border p-3">
      <label className="block text-sm font-semibold">Additional copies<Select disabled={busy||disabled} value={[20,50,100].includes(copies)?String(copies):"custom"} onChange={e=>{if(e.target.value!=="custom")setCopies(Number(e.target.value));else setCopies(1);}}><option value="20">20 copies</option><option value="50">50 copies</option><option value="100">100 copies</option><option value="custom">Custom count</option></Select></label>
      <label className="block text-sm">Number of copies (1–100)<input type="number" min={1} max={100} step={1} value={Number.isNaN(copies)?"":copies} disabled={busy||disabled} onChange={e=>setCopies(e.target.valueAsNumber)} className="mt-1 block min-h-11 w-full rounded-lg border border-surface-border px-3 py-2"/></label>
      <p className="text-xs">Copies remain TEST-only. Team members are copied together. Maximum 1,000 participant entries per batch.</p>
      <button type="button" disabled={disabled||busy||!Number.isInteger(copies)||copies<1||copies>100} onClick={()=>void duplicate()} className="min-h-11 rounded-lg bg-teal-700 px-4 py-2 font-bold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-500 disabled:opacity-50">{busy?"Creating TEST copies…":`Create ${Number.isNaN(copies)?"":copies} TEST copies`}</button>
    </div>}
    {message&&<p role="status" className="max-w-xs text-sm">{message}</p>}
  </div>;
}
