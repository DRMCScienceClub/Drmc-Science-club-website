import Link from "next/link";
import {notFound} from "next/navigation";
import {getFestival} from "@/lib/content";
import {RegistrationForm} from "../../registration-form";
import type {FestivalRegistration} from "@/types/content";

export const dynamic="force-dynamic";
function available(r:FestivalRegistration){
  const now=Date.now();
  return r.status==="open" && (!r.opensAt||Date.parse(r.opensAt)<=now) && (!r.closesAt||now<Date.parse(r.closesAt));
}
export default async function SegmentRegistration({params}:{params:Promise<{slug:string;segmentId:string}>}){
  const {slug,segmentId}=await params;
  const festival=await getFestival(slug);
  if(!festival)notFound();
  const segment=festival.segments.find(s=>s.slug===segmentId);
  const back="/festivals/"+encodeURIComponent(slug);
  const mode=segment?.registrationMode;
  const min=mode==="team"?segment?.minMembers:1,max=mode==="team"?segment?.maxMembers:1;
  const configured=(mode==="individual"||mode==="team") && typeof min==="number" && typeof max==="number" && Number.isInteger(min) && Number.isInteger(max) && min>=1 && max>=min && max<=100;
  return <main className="mx-auto max-w-3xl space-y-6 px-4 py-10 sm:px-8">
    <Link href={back} className="font-bold text-science-700 underline">Back to festival</Link>
    <header className="space-y-2"><p className="font-bold text-teal-700">{festival.title}</p><h1 className="font-display text-3xl font-extrabold">{segment?.title??"Segment unavailable"}</h1></header>
    {segment && <dl className="grid gap-4 rounded-2xl border border-surface-border p-5 sm:grid-cols-2">{[["Category",segment.category],["Eligibility",segment.eligibility],["Team size",configured&&mode==="team"?min+"–"+max+" including the leader":segment.teamSize]].map(([label,value])=>value?<div key={label}><dt className="text-sm font-semibold">{label}</dt><dd>{value}</dd></div>:null)}</dl>}
    {!segment?<p>This segment is unavailable for this festival.</p>:!available(festival.registration)||mode==="closed"?<p>Registration is currently unavailable. {festival.registration.note}</p>:festival.registration.href?
      <a className="inline-block rounded-xl bg-navy-950 px-5 py-3 font-bold text-white" href={festival.registration.href}>Register with the organizer</a>:
      !configured?<p>Registration rules for this segment have not been configured yet.</p>:<>
      {mode==="team" && segment.sameInstitution && <p>All members must attend the same institution.</p>}
      <RegistrationForm festival={slug} segment={segmentId} team={mode==="team"} min={min} max={max} sameInstitution={mode==="team"&&!!segment.sameInstitution}/></>}
  </main>;
}
