import {FestivalResultDetails} from "@/components/festival-result-details";
import Link from "next/link";
import {notFound} from "next/navigation";
import {getFestival} from "@/lib/content";
import {publishedSegmentResults,groupResultsByCategory} from "@/lib/festival-results";
import type { Metadata } from "next";
import { isIndexableFestivalSlug } from "@/lib/search-index";

type Props = { params: Promise<{ slug: string; segmentId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, segmentId } = await params;
  const festival = await getFestival(slug);
  const segment = festival?.segments.find(item => item.slug === segmentId);
  if (!festival || !segment) return { title: "Results unavailable", robots: { index: false, follow: false } };
  const published = publishedSegmentResults(festival.results, segment).length > 0;
  const path = `/festivals/${festival.slug}/results/${segment.slug}`;
  return {
    title: `${segment.title} Results · ${festival.title}`,
    description: `Published results for ${segment.title} at ${festival.title}.`,
    alternates: { canonical: path },
    openGraph: { title: `${segment.title} Results · ${festival.title}`, url: path },
    robots: published && isIndexableFestivalSlug(slug) ? undefined : { index: false, follow: false },
  };
}

export default async function SegmentResults({params}:{params:Promise<{slug:string;segmentId:string}>}) {
  const {slug,segmentId}=await params;
  const festival=await getFestival(slug);
  if(!festival)notFound();
  const segment=festival.segments.find(item=>item.slug===segmentId);
  if(!segment)notFound();
  const results=publishedSegmentResults(festival.results,segment);
  const groups=groupResultsByCategory(results);
  return <main className="site-surface min-h-screen py-12 sm:py-20"><div className="mx-auto max-w-5xl space-y-8 px-4 sm:px-8">
    <Link href={`/festivals/${encodeURIComponent(slug)}`} className="font-bold text-science-700 underline">Back to festival</Link>
    <header className="space-y-2"><p className="font-bold text-teal-700">{festival.title}</p><h1 className="font-display text-3xl font-extrabold text-navy-950 sm:text-5xl">{segment.title} results</h1></header>
    {!results.length?<div className="surface-card rounded-3xl border border-surface-border p-8"><p className="text-lg font-semibold">Results have not been published yet. Please check back later.</p></div>:
      [...groups].map(([category,entries])=><section key={category} className="space-y-4"><h2 className="font-display text-2xl font-bold text-navy-950">{category}</h2>
        <ol className="grid gap-4 sm:grid-cols-2">{entries.map((result,index)=><li key={`${result.position}-${result.recipient}-${index}`} className="surface-card rounded-2xl border border-surface-border p-5 shadow-card">
          <p className="text-sm font-extrabold uppercase tracking-wider text-teal-700">{result.isTie?"Tied · ":""}{result.position}</p>
          <h3 className="mt-2 text-xl font-bold text-navy-950">{result.recipient}</h3><FestivalResultDetails result={result}/>
          {result.resultType==="team"&&<p className="text-xs font-bold uppercase tracking-wider text-science-700">Team</p>}
          {result.institution&&<p className="mt-2 text-slate-600">{result.institution}</p>}
          {(result.grade||result.category)&&<p className="mt-3 text-sm font-semibold text-slate-600">{[result.grade&&(result.grade==="University"?"University":`Class ${result.grade}`),result.category].filter(Boolean).join(" · ")}</p>}
        </li>)}</ol></section>)}
  </div></main>;
}
