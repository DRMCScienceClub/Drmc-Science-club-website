import Link from "next/link";
import {AdminPageHeader} from "../_components/admin-page-header";
import {FestivalPicker} from "./festival-picker";
import {listPublishedMediaChoices} from "@/lib/cms/admin-repository";
import {requireRole} from "@/lib/auth";
import {createSupabaseServerClient} from "@/lib/supabase/server";
import {AdminShell} from "../_components/admin-shell";
import {ResultEditor} from "./editor";
export default async function Results({searchParams}:{searchParams:Promise<{festival?:string}>}){
  const user=await requireRole(["editor","super_admin"],"/admin/results");
  const db=await createSupabaseServerClient();
  const {festival}=await searchParams;
  const {data:festivals,error:listError}=await db.from("festivals").select("id,title,festival_year,edition,starts_at").order("starts_at",{ascending:false,nullsFirst:false});
  if(listError)throw new Error("Cannot load festivals.");
  const chooser=<FestivalPicker festivals={(festivals??[]).map(f=>({id:f.id,title:f.title,year:f.festival_year,edition:f.edition}))} selected={festival}/>;
  const header=<AdminPageHeader title="Festival results" description="Manage placements, awards, and winning participants for each festival."/>;
  if(!festival)return <AdminShell identity={user} active="results"><div className="mx-auto max-w-[1280px] space-y-8">{header}{chooser}<div className="rounded-2xl border border-dashed border-surface-border bg-white px-6 py-14 text-center text-slate-600">Choose a festival to manage its results.</div></div></AdminShell>;
  const {data:parent,error}=await db.from("festivals").select("id,title,slug,data").eq("id",festival??"").maybeSingle();
  if(error||!parent)throw new Error("Open Results from a saved festival.");
  const {data,error:readError}=await db.from("festival_results").select("*").eq("festival_id",parent.id).order("sort_order");
  if(readError)throw new Error("Cannot load results.");
  const ids=(data??[]).map(row=>row.registration_id).filter(Boolean);
  const numbers=new Map<string,string>();
  if(ids.length){
    const {data:linked,error}=await db.from("festival_registrations").select("id,registration_number").in("id",ids);
    if(error)throw new Error("Cannot load linked registration numbers.");
    for(const row of linked??[])numbers.set(row.id,row.registration_number);
  }
  const media=await listPublishedMediaChoices();
  return <AdminShell identity={user} active="results"><div className="mx-auto max-w-[1280px] space-y-7">{header}<div className="flex flex-wrap items-center justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-wide text-slate-500">Selected festival</p><h2 className="text-2xl font-extrabold">{parent.title}</h2></div><div className="flex gap-4"><Link href="/admin/results" className="font-bold text-science-700 underline">Change festival</Link><Link href={`/festivals/${parent.slug}#results`} className="font-bold text-science-700 underline">View public results</Link></div></div><ResultEditor festival={parent.id} segments={parent.data.segments??[]} sources={media.map(m=>({name:m.original_name,url:m.public_url??""}))} rows={(data??[]).map(row=>({...row,number:numbers.get(row.registration_id)??""}))} canDelete={user.role === "super_admin"}/></div></AdminShell>
}
