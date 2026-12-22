import Link from "next/link";
import {notFound} from "next/navigation";
import {getFestival} from "@/lib/content";
import {registrationRules,segmentDestinationState} from "@/lib/segment-registration";
import {RegistrationJourney} from "./registration-journey";

export const dynamic="force-dynamic";
export default async function SegmentRegistration({params,searchParams}:{params:Promise<{slug:string;segmentId:string}>;searchParams:Promise<{step?:string}>}){
  const {slug,segmentId}=await params;
  const {step}=await searchParams;
  const festival=await getFestival(slug);
  if(!festival)notFound();
  const segment=festival.segments.find(s=>s.slug===segmentId);
  const back="/festivals/"+encodeURIComponent(slug)+"#segments";
  if(!segment)return <main className="mx-auto max-w-3xl space-y-5 px-4 py-12 sm:px-8"><Link href={back} className="font-bold text-science-700 underline">Back to segment selection</Link><h1 className="font-display text-3xl font-extrabold">Segment unavailable</h1><p>This segment is unavailable for this festival.</p></main>;
  const rules=registrationRules(segment);
  const state=segmentDestinationState(festival.registration,segment,festival.status,festival.publicationStatus);
  return <RegistrationJourney festival={festival} segment={segment} rules={rules} state={state} initialStep={step==="form"?"form":"info"}/>;
}
