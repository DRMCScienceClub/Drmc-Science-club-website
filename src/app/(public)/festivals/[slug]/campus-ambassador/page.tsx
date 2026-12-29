import type {Metadata} from "next";
import Link from "next/link";
import {notFound} from "next/navigation";
import {getFestival} from "@/lib/content";
import {festivalCaSettings} from "@/lib/campus-ambassador";
import {CaApplicationForm} from "./application-form";

export async function generateMetadata({params}:{params:Promise<{slug:string}>}):Promise<Metadata> {
  const {slug}=await params;
  const festival=await getFestival(slug);
  if(!festival) return {robots:{index:false,follow:false}};
  return {title:`Campus Ambassador | ${festival.title}`,description:`Apply to become a Campus Ambassador for ${festival.title}.`,alternates:{canonical:`/festivals/${slug}/campus-ambassador`}};
}
export default async function CaApplicationPage({params}:{params:Promise<{slug:string}>}) {
  const {slug}=await params;
  const festival=await getFestival(slug);
  if(!festival) notFound();
  const settings=festivalCaSettings(festival.campusAmbassador);
  return <main className="site-surface min-h-screen py-10 sm:py-16"><div className="mx-auto max-w-3xl px-4 sm:px-6">
    <Link href={`/festivals/${slug}`} className="font-bold text-science-700 underline">Back to festival</Link>
    <p className="mt-8 text-xs font-extrabold uppercase tracking-widest text-teal-700">Festival opportunities</p>
    <h1 className="mt-2 font-display text-3xl font-extrabold text-navy-950">{settings.heading}</h1>
    <p className="mt-3 text-slate-600">Represent {festival.title} at your institution.</p>
    <div className="mt-6">{settings.open?<CaApplicationForm festival={slug}/>:<p className="surface-card rounded-2xl border border-surface-border p-6 font-semibold">Registration not open yet.</p>}</div>
  </div></main>;
}
