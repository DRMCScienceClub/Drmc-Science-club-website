import {requireRole} from "@/lib/auth";
import {createSupabaseServerClient} from "@/lib/supabase/server";
import {createSupabaseAdminClient} from "@/lib/supabase/admin";
import {AdminShell} from "../_components/admin-shell";
import {loadFestivals} from "../registration-sheets/source";
import {Directory} from "./directory";
import type {Participant} from "./model";

export default async function ParticipantsPage({searchParams}:{searchParams:Promise<{records?:string;festival?:string}>}) {
  const identity=await requireRole(["super_admin","editor"],"/admin/participants");
  const queryFilters=await searchParams;
  const recordType=["real","test","all"].includes(queryFilters.records??"")?queryFilters.records!:"all";
  const client=await createSupabaseServerClient();
  const {data:legacyReview,error:legacyError}=await client.rpc("registration_email_claim_conflicts");
  const festivalChoices=await loadFestivals();
  const festivals=new Map(festivalChoices.map(f=>[f.id,f]));
  const caReferences=new Map<string,string>();
  const caClient=createSupabaseAdminClient();
  for(let offset=0;;offset+=500){
    const {data,error}=await caClient.from("campus_ambassador_applications").select("id,reference_code").order("id").range(offset,offset+499);
    if(error)throw new Error("Unable to load Campus Ambassador references.");
    for(const app of data)caReferences.set(app.id,app.reference_code);
    if(data.length<500)break;
  }
  const rows:Participant[]=[];
  const persons=new Map<string,string>();
  let cursor="";
  for (;;) {
    let query=client.from("festival_registrations").select("is_test,source,id,registration_number,grade,festival_id,segment_slug,category,participant_name,institution,team_name,status,email_verification_state,participant_key,created_at,attendance,group_id,selected_olympiads,ca_application_id,bkash_transaction_id").neq("status","spot_pending").order("id").limit(500);
    if(cursor) query=query.gt("id",cursor);
    const {data,error}=await query;
    if(error) throw new Error("Unable to load participant registrations.");
    if(!data.length) break;
    for(const r of data) {
      const fest=festivals.get(r.festival_id);
      if(r.participant_key && !persons.has(r.participant_key)) persons.set(r.participant_key,String(persons.size+1));
      rows.push({source:r.is_test?"test":r.email_verification_state==="desk"?"spot":r.source==="online"?"online":"paper",isTest:r.is_test,id:r.id,festivalId:r.festival_id,festival:fest?.title??r.festival_id,segment:r.segment_slug,
        event:fest?.segments.find(s=>s.slug===r.segment_slug)?.title??r.segment_slug,category:r.category,
        number:r.registration_number,grade:r.grade,usesCategories:!!fest?.segments.find(s=>s.slug===r.segment_slug)?.categoryRules.length,
        name:r.participant_name,institution:r.institution,team:r.team_name,status:r.status,verification:r.email_verification_state,attendance:r.attendance,groupId:r.group_id,selectedOlympiads:Array.isArray(r.selected_olympiads)?r.selected_olympiads.filter((name):name is string=>typeof name==="string"):[],
        caReference:r.ca_application_id?caReferences.get(r.ca_application_id):undefined,
        bkashTransactionId:r.bkash_transaction_id,
        person:persons.get(r.participant_key)??null,created:r.created_at,venue:fest?.venue??"",session:fest?.session??""});
    }
    cursor=data[data.length-1].id;
  }
  return <AdminShell identity={identity} active="participants">{!legacyError&&!!legacyReview?.length&&<details className="mb-5 rounded-xl border border-amber-400 p-4"><summary className="cursor-pointer font-semibold">{legacyReview.length} older registration{legacyReview.length===1?" needs":"s need"} email review</summary><p className="mt-2 text-sm">These records were not automatically marked verified. Check each email before resolving it.</p><ul className="mt-3 max-h-52 space-y-1 overflow-y-auto text-sm">{legacyReview.map((item:{registration_id:string;contact_email:string|null;problem:string})=>{const row=rows.find(r=>r.id===item.registration_id);return <li key={item.registration_id}>{row?.number??item.registration_id} · {row?.name??"Participant"} · {item.contact_email??"No email"} · {item.problem.replaceAll("_"," ")}</li>})}</ul></details>}<Directory rows={rows} festivals={festivalChoices} canDelete={identity.role==="super_admin"} initialRecordType={recordType} initialFestivalId={festivalChoices.some(f=>f.id===queryFilters.festival)?queryFilters.festival:""}/></AdminShell>;
}
