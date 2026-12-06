import Image from "next/image";
import Link from "next/link";
import {notFound} from "next/navigation";
import {createSupabaseAdminClient} from "@/lib/supabase/admin";
import {lookupTokenHash} from "@/lib/registration-lookup";
import {PrintButton} from "./print-button";
import "./print.css";

export const dynamic="force-dynamic";
type Card={festival:string;segment:string;number:string;team:string;status:string;venue?:string;schedule?:{date?:string;time?:string;venue?:string};members:{name:string;institution:string;grade:string|null;category:string;number:string}[]};
export default async function RegistrationCard({params}:{params:Promise<{id:string}>}){
  const {id}=await params;
  if(!/^[0-9a-f-]{36}$/i.test(id))notFound();
  const token=await lookupTokenHash();
  if(!token)notFound();
  const {data,error}=await createSupabaseAdminClient().rpc("festival_lookup_card",{p_token_hash:token,p_id:id});
  if(error||!data)notFound();
  const card=data as Card;
  return <main className="registration-card-page mx-auto max-w-3xl space-y-6 px-4 py-10">
    <div className="flex flex-wrap gap-4 print:hidden"><Link href="/festival-registration" className="font-bold text-science-700 underline">Back to my registrations</Link><PrintButton/></div>
    <article className="registration-card rounded-2xl border border-surface-border bg-white p-7 text-navy-950 shadow-card sm:p-10">
      <header className="flex items-center justify-between gap-5 border-b border-slate-300 pb-6">
        <Image src="/images/brand/drmc-college-crest.png" alt="DRMC crest" width={60} height={60}/>
        <div className="text-center"><p className="font-bold">Dhaka Residential Model College</p><p>DRMC Science Club</p><h1 className="mt-2 text-xl font-extrabold">Festival registration card</h1></div>
        <Image src="/images/brand/drmc-science-club-logo.png" alt="DRMC Science Club logo" width={70} height={70}/>
      </header>
      <div className="mt-7 grid gap-4 sm:grid-cols-2"><div><p className="text-sm">Festival</p><p className="font-bold">{card.festival}</p></div><div><p className="text-sm">Event / segment</p><p className="font-bold">{card.segment}</p></div><div><p className="text-sm">Registration No.</p><p className="font-bold">{card.number}</p></div><div><p className="text-sm">Status</p><p className="font-bold">{card.status}</p></div>{card.team&&<div className="sm:col-span-2"><p className="text-sm">Team</p><p className="font-bold">{card.team}</p></div>}{card.schedule?.date&&<div><p className="text-sm">Event date</p><p className="font-bold">{card.schedule.date}</p></div>}{card.schedule?.time&&<div><p className="text-sm">Event time</p><p className="font-bold">{card.schedule.time}</p></div>}{(card.schedule?.venue||card.venue)&&<div><p className="text-sm">Venue</p><p className="font-bold">{card.schedule?.venue||card.venue}</p></div>}</div>
      <h2 className="mt-8 border-t border-slate-300 pt-5 font-bold">{card.team?"Team leader and members":"Participant"}</h2>
      <ol className="mt-3 space-y-3">{card.members.map((member,index)=><li key={member.number} className="break-inside-avoid rounded-lg border border-slate-300 p-3"><span className="font-bold">{index+1}. {member.name}</span>{card.team&&index===0?" (Team leader)":""}<span className="block text-sm">{member.institution}{member.grade?` · ${member.grade==="University"?"University":`Class ${member.grade}`}`:""}{member.category?` · ${member.category}`:""}</span></li>)}</ol>
    </article>
  </main>;
}
