import Link from "next/link";
import {notFound} from "next/navigation";
import {getFestival} from "@/lib/content";
import {RegistrationForm} from "../../registration-form";
import {registrationRules,segmentDestinationState} from "@/lib/segment-registration";

export const dynamic="force-dynamic";
export default async function SegmentRegistration({params}:{params:Promise<{slug:string;segmentId:string}>}){
  const {slug,segmentId}=await params;
  const festival=await getFestival(slug);
  if(!festival)notFound();
  const segment=festival.segments.find(s=>s.slug===segmentId);
  const back="/festivals/"+encodeURIComponent(slug);
  const rules=segment && registrationRules(segment);
  const state=segment && segmentDestinationState(festival.registration,segment,festival.status,festival.publicationStatus);
  return <main className="mx-auto max-w-3xl space-y-6 px-4 py-10 sm:px-8">
    <Link href={back} className="font-bold text-science-700 underline">Back to festival</Link>
    <header className="space-y-2"><p className="font-bold text-teal-700">{festival.title}</p><h1 className="font-display text-3xl font-extrabold">{segment?.title??"Segment unavailable"}</h1></header>
    {segment && <dl className="grid gap-4 rounded-2xl border border-surface-border p-5 sm:grid-cols-2">{[["Category",segment.category],["Eligibility",segment.eligibility],["Team size",rules?.team?rules.min+"–"+rules.max+" including the leader":undefined]].map(([label,value])=>value?<div key={label}><dt className="text-sm font-semibold">{label}</dt><dd>{value}</dd></div>:null)}</dl>}
    {!segment?<p>This segment is unavailable for this festival.</p>:state==="results"?<div className="surface-card rounded-2xl border border-surface-border p-6"><p>Registration has closed for this segment.</p><Link href={`/festivals/${encodeURIComponent(slug)}/results/${encodeURIComponent(segmentId)}`} className="mt-3 inline-block font-bold text-science-700 underline">View results</Link></div>:state==="not-open"?<p>Registration has not opened yet. {festival.registration.note}</p>:state==="unavailable"?<p>Registration is currently unavailable. {festival.registration.note}</p>:state==="external" && festival.registration.href?
      <a className="inline-block rounded-xl bg-navy-950 px-5 py-3 font-bold text-white" href={festival.registration.href}>Register with the organizer</a>:
      !rules?<p>The organizers have not finished setting up online registration for this segment. Please check back or contact the club.</p>:<>
      {rules.sameInstitution && <p>All members must attend the same institution.</p>}
      <RegistrationForm festival={slug} segment={segmentId} festivalTitle={festival.title} segmentTitle={segment.title} {...rules}/></>}
  </main>;
}
