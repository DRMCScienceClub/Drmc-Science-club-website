import {requireRole} from "@/lib/auth";
import {createSupabaseServerClient} from "@/lib/supabase/server";
import {AdminShell} from "../_components/admin-shell";
import {loadFestivals} from "../registration-sheets/source";
import {Directory} from "./directory";
import type {Participant} from "./model";

export default async function ParticipantsPage() {
  const identity=await requireRole(["super_admin","editor"],"/admin/participants");
  const client=await createSupabaseServerClient();
  const festivalChoices=await loadFestivals();
  const festivals=new Map(festivalChoices.map(f=>[f.id,f]));
  const rows:Participant[]=[];
  const persons=new Map<string,string>();
  let cursor="";
  for (;;) {
    let query=client.from("festival_registrations").select("id,registration_number,grade,festival_id,segment_slug,category,participant_name,institution,team_name,status,participant_key,created_at,attendance,group_id").order("id").limit(500);
    if(cursor) query=query.gt("id",cursor);
    const {data,error}=await query;
    if(error) throw new Error("Unable to load participant registrations.");
    if(!data.length) break;
    for(const r of data) {
      const fest=festivals.get(r.festival_id);
      if(r.participant_key && !persons.has(r.participant_key)) persons.set(r.participant_key,String(persons.size+1));
      rows.push({id:r.id,festivalId:r.festival_id,festival:fest?.title??r.festival_id,segment:r.segment_slug,
        event:fest?.segments.find(s=>s.slug===r.segment_slug)?.title??r.segment_slug,category:r.category,
        number:r.registration_number,grade:r.grade,usesCategories:!!fest?.segments.find(s=>s.slug===r.segment_slug)?.categoryRules.length,
        name:r.participant_name,institution:r.institution,team:r.team_name,status:r.status,attendance:r.attendance,groupId:r.group_id,
        person:persons.get(r.participant_key)??null,created:r.created_at,venue:fest?.venue??"",session:fest?.session??""});
    }
    cursor=data[data.length-1].id;
  }
  return <AdminShell identity={identity} active="participants"><Directory rows={rows} festivals={festivalChoices} canDelete={identity.role==="super_admin"}/></AdminShell>;
}
