"use client";

import {useEffect,useState} from "react";
import Link from "next/link";
import type {Festival,FestivalSegment} from "@/types/content";
import {parseDhakaDateTime} from "@/lib/dhaka-time";
import {registrationRules,projectTypesForGrade} from "@/lib/segment-registration";
import {RegistrationForm} from "../../registration-form";
import {publishedSegmentResults} from "@/lib/festival-results";
import {displayRegistrationFee} from "@/lib/spot-registration";
import {isPaidRegistrationFee} from "@/lib/bkash-transaction";

type Rules=NonNullable<ReturnType<typeof registrationRules>>;
type Props={festival:Festival;segment:FestivalSegment;rules:Rules|null;state:string;initialStep:"info"|"form"};
function dhakaLabel(value?:string){
  const time=value?parseDhakaDateTime(value):undefined;
  return time===undefined?null:new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Dhaka",dateStyle:"medium",timeStyle:"short"}).format(new Date(time));
}

export function RegistrationJourney({festival,segment,rules,state,initialStep}:Props){
  const canRegister=state==="register" && rules!==null;
  const [step,setStep]=useState<"info"|"form">(canRegister?initialStep:"info");
  const [visitedForm,setVisitedForm]=useState(canRegister&&initialStep==="form");
  useEffect(()=>{
    const sync=()=>{const next=new URL(window.location.href).searchParams.get("step")==="form"&&canRegister?"form":"info";setStep(next);if(next==="form")setVisitedForm(true);};
    window.addEventListener("popstate",sync);
    return ()=>window.removeEventListener("popstate",sync);
  },[canRegister]);
  function go(next:"info"|"form"){
    const url=new URL(window.location.href);
    if(next==="form")url.searchParams.set("step","form");else url.searchParams.delete("step");
    window.history.pushState(null,"",url);
    setStep(next);
    if(next==="form")setVisitedForm(true);
    window.scrollTo({top:0});
  }
  const back=`/festivals/${encodeURIComponent(festival.slug)}#segments`;
  const results=`/festivals/${encodeURIComponent(festival.slug)}/results/${encodeURIComponent(segment.slug)}`;
  const hasPublishedResults=publishedSegmentResults(festival.results,segment).length>0;
  const facts=[
    ["Category",segment.category],
    ["Eligibility",segment.eligibility],
    ["Eligible classes",rules?.eligibleClasses.map(value=>value==="University"?value:`Class ${value}`).join(", ")],
    ["Project types",rules?.registrationKind==="project-display"?(()=>{const types=new Set(rules.eligibleClasses.flatMap(grade=>projectTypesForGrade(grade,rules.registrationKind)));return types.size?`${[...types].join(", ")} (Secondary and Senior classes)`:""})():""],
    ["Team size",rules?.team?`${rules.min}–${rules.max} including the leader`:rules?"Individual entry":segment.teamSize],
    ["Fee",displayRegistrationFee(segment.fee)],
    ["Registration opens",dhakaLabel(festival.registration.opensAt)],
    ["Registration closes",dhakaLabel(festival.registration.closesAt)],
  ].filter((item):item is [string,string]=>Boolean(item[1]));
  return <main className="site-surface min-h-[70vh] py-8 sm:py-16"><div className="mx-auto max-w-4xl space-y-6 px-4 sm:space-y-8 sm:px-8">
    <Link href={back} className="inline-flex min-h-11 items-center font-bold text-science-700 underline underline-offset-4">← Back to segment selection</Link>
    <header className="space-y-3"><p className="eyebrow">{step==="form"?"Step 2 · Registration form":"Step 1 · Information and rules"}</p><p className="font-bold text-teal-700">{festival.title}</p><h1 className="font-display text-3xl font-extrabold tracking-tight text-navy-950 sm:text-4xl">{segment.title}</h1></header>
    {step==="info"&&<div className="space-y-6">
      {(segment.summary||festival.summary)&&<section className="surface-card rounded-2xl border border-surface-border p-5 sm:p-7"><h2 className="text-xl font-extrabold text-navy-950">About this event</h2><p className="mt-3 whitespace-pre-line leading-7 text-slate-700">{segment.summary||festival.summary}</p></section>}
      {facts.length>0&&<section className="surface-card rounded-2xl border border-surface-border p-5 sm:p-7"><h2 className="text-xl font-extrabold text-navy-950">At a glance</h2><dl className="mt-5 grid gap-x-8 gap-y-5 sm:grid-cols-2">{facts.map(([label,value])=><div key={label} className="min-w-0 border-t border-surface-border pt-3"><dt className="text-xs font-extrabold uppercase tracking-wider text-slate-500">{label}</dt><dd className="mt-1 break-words font-semibold text-navy-900">{value}</dd></div>)}</dl></section>}
      {(segment.instructions||festival.registration.note||rules?.sameInstitution||festival.rulebook)&&<section className="surface-card rounded-2xl border border-surface-border p-5 sm:p-7"><h2 className="text-xl font-extrabold text-navy-950">Information and rules</h2>{segment.instructions&&<div className="mt-4 whitespace-pre-line break-words leading-7 text-slate-700">{segment.instructions}</div>}{festival.registration.note&&<p className="mt-4 leading-7 text-slate-700">{festival.registration.note}</p>}{rules?.sameInstitution&&<p className="mt-4 leading-7 text-slate-700">All team members must attend the same institution.</p>}{festival.rulebook&&<a href={festival.rulebook.href} target="_blank" rel="noreferrer" className="mt-5 inline-flex min-h-11 items-center font-bold text-science-700 underline underline-offset-4">View festival rulebook ↗</a>}</section>}
      {canRegister?<button type="button" onClick={()=>go("form")} className="inline-flex min-h-12 items-center justify-center rounded-xl bg-gold-300 px-6 py-3 font-bold text-navy-950 shadow-lg shadow-black/15 hover:bg-gold-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-science-500">Continue to registration →</button>:
        <section role="status" className="surface-card rounded-2xl border border-surface-border p-6"><h2 className="font-bold text-navy-950">Registration status</h2><p className="mt-2 text-slate-700">{state==="results"?"Registration has closed for this segment.":state==="not-open"?"Registration opens soon.":state==="incomplete"?"The organizers have not finished setting up online registration for this segment. Please check back or contact the club.":state==="external"?"Registration is managed by the organizer.":"Registration is currently unavailable."}</p>{state==="results"&&(hasPublishedResults?<Link href={results} className="mt-4 inline-flex min-h-11 items-center font-bold text-science-700 underline">View results</Link>:<p className="mt-4 text-sm text-slate-600">Results not available</p>)}{state==="external"&&festival.registration.href&&<a href={festival.registration.href} className="mt-4 inline-flex min-h-11 items-center font-bold text-science-700 underline">Register with the organizer</a>}</section>}
    </div>}
    {visitedForm&&rules&&<div hidden={step!=="form"} className="space-y-6">{step==="form"&&<button type="button" onClick={()=>go("info")} className="min-h-11 font-bold text-science-700 underline underline-offset-4">← Review information and rules</button>}<RegistrationForm festival={festival.slug} segment={segment.slug} festivalTitle={festival.title} segmentTitle={segment.title} requiresBkashTransactionId={isPaidRegistrationFee(segment.fee)} olympiadEvents={segment.olympiadSection?segment.olympiadEvents:undefined} {...rules}/></div>}
  </div></main>;
}
