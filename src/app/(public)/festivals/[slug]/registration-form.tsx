"use client";

import {feeLabel,type SpotReceipt} from "@/lib/spot-registration";
import { Checkbox } from "@/components/ui/checkbox";

import {useRef,useState} from "react";
import {useRouter} from "next/navigation";
import {Select} from "@/components/ui/select";
import {registrationClasses,categoriesForClass,categoryForClass,projectTypesForGrade,type CategoryRule} from "@/lib/segment-registration";
import {contactPhoneHint,normalizeContactPhone} from "@/lib/registration-phone";
import {checkCaReference,registerParticipant} from "./registration-action";
import type {RegistrationCardData} from "@/components/features/registration-card";

type Props={onSpotSuccess?:(receipt:SpotReceipt,cards:RegistrationCardData[])=>void;spotFee?:number;requiresBkashTransactionId?:boolean;festival:string;segment:string;festivalTitle:string;segmentTitle:string;team:boolean;min:number;max:number;sameInstitution:boolean;eligibleClasses:string[];categoryRules:CategoryRule[];allowMixedClasses:boolean;registrationKind:"standard"|"project-display";olympiadEvents?:{name:string;description?:string;groups:string[];enabled:boolean}[]};
const field="mt-1 block min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3";
export function RegistrationForm({onSpotSuccess,spotFee,requiresBkashTransactionId=false,festival,segment,festivalTitle,segmentTitle,team,min,max,sameInstitution,eligibleClasses,categoryRules,allowMixedClasses,registrationKind,olympiadEvents=[]}:Props) {
  const router=useRouter();
  const [ids,setIds]=useState(()=>Array.from({length:min},(_,i)=>i));
  const next=useRef(min),request=useRef(""),lock=useRef(false);
  const [busy,setBusy]=useState(false),[message,setMessage]=useState("");
  const [grades,setGrades]=useState<Record<number,string>>({});
  const [categories,setCategories]=useState<Record<number,string>>({});
  const [projectType,setProjectType]=useState("");
  const [selectedOlympiads,setSelectedOlympiads]=useState<string[]>([]);
  const [caReferenceStatus,setCaReferenceStatus]=useState("");
  const leaderGrade=grades[ids[0]]??"";
  const allowedProjectTypes=projectTypesForGrade(leaderGrade,registrationKind);
  return <form method="post" autoComplete={spotFee!==undefined?"off":undefined} className="space-y-5" onSubmit={async e=>{
    e.preventDefault(); if(lock.current)return;
    const data=new FormData(e.currentTarget);
    const members=ids.map(id=>({name:String(data.get("name"+id)),institution:String(data.get("institution"+id)).trim(),
      grade:String(data.get("grade"+id)),category:String(data.get("category"+id)??""),email:String(data.get("email"+id)??"").trim(),phone:String(data.get("phone"+id)??"")}));
    const invalidPhone=members.findIndex((member,index)=>(index===0 || member.phone.trim()) && !normalizeContactPhone(member.phone));
    if(invalidPhone>=0){setMessage(`${team && invalidPhone>0?`Member ${invalidPhone+1}: `:""}Enter a valid Bangladesh mobile number (01XXXXXXXXX or +8801XXXXXXXXX).`);return;}
    if(sameInstitution && members.some(m=>m.institution.toLowerCase()!==members[0].institution.toLowerCase())){
      setMessage("All members must be from the same institution for this segment.");return;
    }
    if(team && !allowMixedClasses && members.some(m=>m.grade!==members[0].grade || m.category!==members[0].category)){
      setMessage("All team members must have the same class and category for this segment.");return;
    }
    const olympiads=ids.length?Array.from(data.getAll("olympiads")).map(String):[];
    if(olympiadEvents.length && !olympiads.length){setMessage("Choose at least one Olympiad.");return;}
    lock.current=true;setBusy(true);setMessage("");
    try {
      request.current ||= crypto.randomUUID();
      const teamName=String(data.get("team")??"");
      const result=await registerParticipant({festival,segment,spotFee,paymentReceived:data.get("paymentReceived")==="on",bkashTransactionId:String(data.get("bkashTransactionId")??""),request:request.current,team:teamName,projectType:String(data.get("projectType")??""),members,olympiads,caReference:String(data.get("caReference")??""),confirmed:data.get("confirmed")==="on",website:String(data.get("website")??"")});
      if(result.receipt && onSpotSuccess) onSpotSuccess(result.receipt,result.cards??[]);
      else if(result.confirmationRef) router.push(`/festival-registration/confirm?ref=${encodeURIComponent(result.confirmationRef)}`);
      else setMessage(result.message??"Please check your details.");
    }catch{setMessage("Unable to confirm registration. Please retry.");}
    finally{lock.current=false;setBusy(false);}
  }}>
    {spotFee===undefined&&<p className="font-semibold">{festivalTitle} · {segmentTitle}</p>}
    <p className="text-sm">Fields marked <span className="font-bold text-red-600">*</span> are required.</p>
    <div className="absolute -left-[9999px]" aria-hidden="true"><label>Website<input name="website" tabIndex={-1} autoComplete="off"/></label></div>
    <fieldset disabled={busy} className="space-y-5">
      {team && <label className="block font-bold">Team name <span className="text-red-600">*</span><input name="team" required maxLength={100} className={field}/></label>}
      {ids.map((id,index)=><section key={id} className="surface-card min-w-0 space-y-4 rounded-2xl border border-surface-border p-4 sm:p-7">
        <h2 className="text-lg font-bold">{team?(index===0?"Team leader":"Member "+(index+1)):"Participant details"}</h2>
        <div className="grid gap-4 sm:grid-cols-2">
        <label>Participant name <span className="text-red-600">*</span><input name={"name"+id} required minLength={2} maxLength={120} className={field}/></label>
        <label>Institution <span className="text-red-600">*</span><input name={"institution"+id} required minLength={2} maxLength={180} className={field}/></label>
        <label>Class / grade <span className="text-red-600">*</span><Select name={"grade"+id} value={grades[id]??""} onChange={e=>{const grade=e.target.value,choices=categoriesForClass({categoryRules},grade);setGrades({...grades,[id]:grade});setCategories({...categories,[id]:choices[0]??""});if(!projectTypesForGrade(grade,registrationKind).includes(projectType as typeof allowedProjectTypes[number]))setProjectType("")}} required><option value="" disabled>Select class</option>{registrationClasses.filter(c=>eligibleClasses.includes(c)).map(c=><option key={c} value={c}>{c==="University"?c:`Class ${c}`}</option>)}</Select></label>
        {(()=>{const choices=categoriesForClass({categoryRules},grades[id]??"");const category=choices.find(choice=>choice===categories[id])??choices[0]??"";return <label>Category{choices.length>1?<Select name={"category"+id} value={category} onChange={e=>setCategories({...categories,[id]:e.target.value})}>{choices.map(choice=><option key={choice} value={choice}>{choice}</option>)}</Select>:<><input type="hidden" name={"category"+id} value={category}/><span className="mt-1 block min-h-11 rounded-xl border border-surface-border px-3 py-3">{category||"Select a class"}</span></>}</label>})()}
        <label>Email <span className="text-red-600">*</span><input type="email" name={"email"+id} required maxLength={254} className={field}/></label>
        <label>Contact phone number {index===0?<span className="text-red-600">*</span>:<span className="text-sm text-slate-500">(optional)</span>}<input type="tel" name={"phone"+id} required={index===0} autoComplete={index===0&&spotFee===undefined?"tel":"off"} inputMode="tel" maxLength={24} className={field} aria-describedby={index===0?`contact-phone-hint-${id}`:undefined}/>{index===0&&<span id={`contact-phone-hint-${id}`} className="mt-1 block text-sm text-slate-500">{contactPhoneHint}</span>}</label>
        </div>
        {index>0 && ids.length>min && <button type="button" className="min-h-11 justify-self-start rounded-lg border border-red-300 bg-red-50 px-3 font-bold text-red-700 underline decoration-2 underline-offset-2 transition-colors hover:bg-red-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600" onClick={()=>setIds(ids.filter(x=>x!==id))}>Remove member</button>}
      </section>)}
        {registrationKind==="project-display" && <label className="block">Project type {allowedProjectTypes.length>0&&<span className="text-red-600">*</span>}{allowedProjectTypes.length>0?<Select name="projectType" value={projectType} onChange={e=>setProjectType(e.target.value)} required><option value="">Select project type</option>{allowedProjectTypes.map(type=><option key={type} value={type}>{type}</option>)}</Select>:<span className="mt-1 block text-sm">No project type is available for {leaderGrade?`Class ${leaderGrade}`:"the selected class"}.</span>}</label>}
      {olympiadEvents.length>0&&<fieldset className="rounded-2xl border border-surface-border p-4"><legend className="px-2 text-lg font-bold">Choose Olympiads</legend><p className="mb-3 text-sm text-slate-600">Select one or more events. Total: Free.</p><div className="grid gap-2 sm:grid-cols-2">{olympiadEvents.filter(event=>event.enabled&&event.groups.includes(categoryForClass(leaderGrade)??"")).map(event=><label key={event.name} className="flex items-start gap-3 rounded-xl border border-surface-border p-3"><Checkbox name="olympiads" value={event.name} checked={selectedOlympiads.includes(event.name)} onChange={e=>{const checked=e.currentTarget.checked;setSelectedOlympiads(current=>checked?[...current,event.name]:current.filter(name=>name!==event.name));}}/><span><strong>{event.name}</strong>{event.description&&<span className="block text-sm text-slate-600">{event.description}</span>}</span></label>)}</div>{!leaderGrade&&<p className="text-sm text-slate-600">Choose a class to see eligible Olympiads.</p>}</fieldset>}
      {team && ids.length<max && <button type="button" className="min-h-11 rounded-xl border px-4 py-2 font-bold" onClick={()=>setIds([...ids,next.current++])}>Add member</button>}
      <label className="block">Campus Ambassador reference <span className="text-sm text-slate-500">(optional)</span><input name="caReference" maxLength={20} pattern="[Cc][Aa]-(?:[0-9]{8}|[A-Fa-f0-9]{12})" placeholder="CA-12345678" className={field} onChange={()=>setCaReferenceStatus("")} onBlur={async event=>{const value=event.currentTarget.value.trim();if(!value){setCaReferenceStatus("");return;}setCaReferenceStatus(await checkCaReference(festival,value)?"Verified CA reference for this festival.":"Reference not found or not verified for this festival.");}}/><span className="mt-1 block text-sm text-slate-500">Leave blank if no Campus Ambassador referred you. The reference must belong to an email-verified CA for this festival.</span></label>
      {caReferenceStatus&&<p role="status" className="text-sm font-semibold">{caReferenceStatus}</p>}
      {spotFee===undefined&&requiresBkashTransactionId&&<label className="block font-bold">bKash transaction ID <span className="text-red-600">*</span><input name="bkashTransactionId" required minLength={6} maxLength={32} pattern="[A-Za-z0-9]{6,32}" autoComplete="off" className={field} aria-describedby="bkash-transaction-hint"/><span id="bkash-transaction-hint" className="mt-1 block text-sm font-normal text-slate-600">Enter the transaction ID from your bKash Send Money payment.</span></label>}
      <label className="flex min-h-11 cursor-pointer items-start gap-3"><Checkbox name="confirmed" required className="mt-1"/> I confirm these details are accurate and this is not a duplicate registration. <span className="text-red-600">*</span></label>
      {spotFee!==undefined&&<div className="space-y-2 border-t border-surface-border pt-4">
        <p className="font-bold">Volunteer submission</p>
        {spotFee>0&&<label className="flex min-h-11 cursor-pointer items-start gap-3"><Checkbox name="paymentReceived" required/> I received {feeLabel(spotFee)} for this registration. <span className="text-red-600">*</span></label>}
      </div>}
      <button className="block min-h-12 w-full rounded-xl bg-navy-950 px-5 py-3 font-bold text-white sm:w-auto">{busy?"Submitting…":spotFee!==undefined?"Register participant":"Submit registration"}</button>
    </fieldset>
    {message && <p role="alert" className="font-bold text-red-700">{message}</p>}
  </form>;
}
