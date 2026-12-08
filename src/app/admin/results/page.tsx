import {listPublishedMediaChoices} from "@/lib/cms/admin-repository";
import {requireRole} from "@/lib/auth";
import {createSupabaseServerClient} from "@/lib/supabase/server";
import {AdminShell} from "../_components/admin-shell";
import {ResultEditor} from "./editor";
export default async function Results({searchParams}:{searchParams:Promise<{festival?:string}>}){
  const user=await requireRole(["editor","super_admin"],"/admin/results");
  const db=await createSupabaseServerClient();
  const {festival}=await searchParams;
  const {data:festivals,error:listError}=await db.from("festivals").select("id,title").order("title");
  if(listError)throw new Error("Cannot load festivals.");
  const chooser=<form className="mb-6 flex flex-wrap gap-3"><label>Festival * <select name="festival" defaultValue={festival} required><option value="">Select festival</option>{festivals.map(f=><option value={f.id} key={f.id}>{f.title}</option>)}</select></label><button>Open results</button></form>;
  if(!festival)return <AdminShell identity={user} active="results"><h1 className="text-3xl font-bold">Festival results</h1>{chooser}</AdminShell>;
  const {data:parent,error}=await db.from("festivals").select("id,title,data").eq("id",festival??"").maybeSingle();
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
  return <AdminShell identity={user} active="results">{chooser}<h1 className="mb-6 text-3xl font-bold">{parent.title} results</h1><ResultEditor festival={parent.id} segments={parent.data.segments??[]} sources={media.map(m=>({name:m.original_name,url:m.public_url??""}))} rows={(data??[]).map(row=>({...row,number:numbers.get(row.registration_id)??""}))}/></AdminShell>
}
