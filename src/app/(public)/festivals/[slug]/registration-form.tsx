"use client";

import { Checkbox } from "@/components/ui/checkbox";

import {useRef,useState} from "react";
import Link from "next/link";
import {useRouter} from "next/navigation";
import {Select} from "@/components/ui/select";
import {registrationClasses,categoriesForClass,projectTypesForCategory,type CategoryRule} from "@/lib/segment-registration";
import {contactPhoneHint,normalizeContactPhone} from "@/lib/registration-phone";
import {registerParticipant} from "./registration-action";

type Props={festival:string;segment:string;festivalTitle:string;segmentTitle:string;team:boolean;min:number;max:number;sameInstitution:boolean;eligibleClasses:string[];categoryRules:CategoryRule[];allowMixedClasses:boolean;registrationKind:"standard"|"project-display"};
const field="mt-1 block min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3";
export function RegistrationForm({festival,segment,festivalTitle,segmentTitle,team,min,max,sameInstitution,eligibleClasses,categoryRules,allowMixedClasses,registrationKind}:Props) {
  const router=useRouter();
  const [ids,setIds]=useState(()=>Array.from({length:min},(_,i)=>i));
  const next=useRef(min),request=useRef(""),lock=useRef(false);
  const [busy,setBusy]=useState(false),[message,setMessage]=useState("");
  const [receipt,setReceipt]=useState<{id:string;summary:string;references:{name:string;number:string}[];deliveryMessage?:string}|null>(null);
  const [grades,setGrades]=useState<Record<number,string>>({});
  const [projectType,setProjectType]=useState("");
  const leaderCategory=categoriesForClass({categoryRules},grades[ids[0]]??"")[0]??"";
  const allowedProjectTypes=projectTypesForCategory(leaderCategory,registrationKind);
  if(receipt) return <section role="status" className="surface-card space-y-3 rounded-2xl border p-6"><h2 className="text-xl font-bold">Registration received — confirm your email.</h2><p>{festivalTitle} · {segmentTitle}</p><p>{receipt.summary}</p><p>Registration No.: <strong>{receipt.id}</strong></p>{receipt.references.length>1&&<ul className="space-y-1">{receipt.references.map(r=><li key={r.number}>{r.name}: <strong>{r.number}</strong></li>)}</ul>}<p>{receipt.deliveryMessage}</p><p>Each participant must confirm independently before the participation deadline.</p><Link href="/festival-registration" className="font-bold text-science-700 underline">Find my registration</Link></section>;
  return <form className="space-y-5" onSubmit={async e=>{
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
    lock.current=true;setBusy(true);setMessage("");
    try {
      request.current ||= crypto.randomUUID();
      const teamName=String(data.get("team")??"");
      const result=await registerParticipant({festival,segment,request:request.current,team:teamName,projectType:String(data.get("projectType")??""),members,confirmed:data.get("confirmed")==="on",website:String(data.get("website")??"")});
      if(result.reference){
        if(result.confirmationRef) router.push(`/festival-registration/confirm?ref=${encodeURIComponent(result.confirmationRef)}`);
        else setReceipt({id:result.reference,references:result.references??[],deliveryMessage:result.deliveryMessage,summary:team?teamName+" · "+members.map(m=>m.name).join(", "):members[0].name+" · "+members[0].institution});
      }
      else setMessage(result.message??"Please check your details.");
    }catch{setMessage("Unable to confirm registration. Please retry.");}
    finally{lock.current=false;setBusy(false);}
  }}>
    <p className="text-sm">Fields marked <span className="font-bold text-red-600">*</span> are required.</p>
    <div className="absolute -left-[9999px]" aria-hidden="true"><label>Website<input name="website" tabIndex={-1} autoComplete="off"/></label></div>
    <fieldset disabled={busy} className="space-y-5">
      {team && <label className="block font-bold">Team name <span className="text-red-600">*</span><input name="team" required maxLength={100} className={field}/></label>}
      {ids.map((id,index)=><section key={id} className="surface-card min-w-0 space-y-4 rounded-2xl border border-surface-border p-4 sm:p-7">
        <h2 className="text-lg font-bold">{team?(index===0?"Team leader":"Member "+(index+1)):"Participant details"}</h2>
        <div className="grid gap-4 sm:grid-cols-2">
        <label>Participant name <span className="text-red-600">*</span><input name={"name"+id} required minLength={2} maxLength={120} className={field}/></label>
        <label>Institution <span className="text-red-600">*</span><input name={"institution"+id} required minLength={2} maxLength={180} className={field}/></label>
        <label>Class / grade <span className="text-red-600">*</span><Select name={"grade"+id} value={grades[id]??""} onChange={e=>{setGrades({...grades,[id]:e.target.value});if(!projectTypesForCategory(categoriesForClass({categoryRules},e.target.value)[0]??"",registrationKind).includes(projectType as typeof allowedProjectTypes[number]))setProjectType("")}} required><option value="" disabled>Select class</option>{registrationClasses.filter(c=>eligibleClasses.includes(c)).map(c=><option key={c} value={c}>{c==="University"?c:`Class ${c}`}</option>)}</Select></label>
        <label>Category<input type="hidden" name={"category"+id} value={categoriesForClass({categoryRules},grades[id]??"")[0]??""}/><span className="mt-1 block min-h-11 rounded-xl border border-surface-border px-3 py-3">{categoriesForClass({categoryRules},grades[id]??"")[0]??"Select a class"}</span></label>
        <label>Email <span className="text-red-600">*</span><input type="email" name={"email"+id} required maxLength={254} className={field}/></label>
        <label>Contact phone number {index===0?<span className="text-red-600">*</span>:<span className="text-sm text-slate-500">(optional)</span>}<input type="tel" name={"phone"+id} required={index===0} autoComplete={index===0?"tel":"off"} inputMode="tel" maxLength={24} className={field} aria-describedby={index===0?`contact-phone-hint-${id}`:undefined}/>{index===0&&<span id={`contact-phone-hint-${id}`} className="mt-1 block text-sm text-slate-500">{contactPhoneHint}</span>}</label>
        </div>
        {index>0 && ids.length>min && <button type="button" className="min-h-11 justify-self-start font-bold underline" onClick={()=>setIds(ids.filter(x=>x!==id))}>Remove member</button>}
      </section>)}
      {registrationKind==="project-display" && <label className="block">Project type {allowedProjectTypes.length>0&&<span className="text-red-600">*</span>}{allowedProjectTypes.length>0?<Select name="projectType" value={projectType} onChange={e=>setProjectType(e.target.value)} required><option value="">Select project type</option>{allowedProjectTypes.map(type=><option key={type} value={type}>{type}</option>)}</Select>:<span className="mt-1 block text-sm">No project type is available for {leaderCategory||"the selected class"}.</span>}</label>}
      {team && ids.length<max && <button type="button" className="min-h-11 rounded-xl border px-4 py-2 font-bold" onClick={()=>setIds([...ids,next.current++])}>Add member</button>}
      <label className="flex min-h-11 cursor-pointer items-start gap-3"><Checkbox name="confirmed" required className="mt-1"/> I confirm these details are accurate and this is not a duplicate registration. <span className="text-red-600">*</span></label>
      <button className="block min-h-12 w-full rounded-xl bg-navy-950 px-5 py-3 font-bold text-white sm:w-auto">{busy?"Submitting…":"Submit registration"}</button>
    </fieldset>
    {message && <p role="alert" className="font-bold text-red-700">{message}</p>}
  </form>;
}
