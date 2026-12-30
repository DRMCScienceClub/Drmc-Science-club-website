import Link from "next/link";
import {notFound} from "next/navigation";
import {z} from "zod";
import {requireRole} from "@/lib/auth";
import {createSupabaseServerClient} from "@/lib/supabase/server";
import {AdminShell} from "../../_components/admin-shell";
import {loadFestivals} from "../../registration-sheets/source";
import {AttendanceForm,CancelPlaceForm,ContactPhoneForm,PaperForm} from "./forms";

export default async function Operations({searchParams}:{searchParams:Promise<{id?:string}>}) {
  const identity=await requireRole(["editor","super_admin"],"/admin/participants/operations");
  const {id}=await searchParams;
  if(id!==undefined && !z.uuid().safeParse(id).success) notFound();
  const festivals=await loadFestivals();
  let content;
  if(id){
    const client=await createSupabaseServerClient();
    const {data:r,error}=await client.from("festival_registrations")
      .select("is_test,participant_name,registration_number,grade,category,project_type,selected_olympiads,festival_id,segment_slug,attendance,internal_remarks,status,revision,source,sheet_reference,sheet_serial,contact_phone")
      .eq("id",id).maybeSingle();
    if(error) throw new Error("Unable to read participant details.");
    if(!r) notFound();
    const festival=festivals.find(f=>f.id===r.festival_id);
    content=<>{r.is_test&&<p className="rounded-xl border border-amber-500 p-3 font-bold">TEST registration — excluded from real participation and public lookup.</p>}<p>{r.participant_name} · {festival?.title} · {festival?.segments.find(s=>s.slug===r.segment_slug)?.title??r.segment_slug}</p>
      <p>Registration No.: {r.registration_number} · Class: {r.grade??"Not recorded"}{r.category&&` · ${r.category}`}{r.project_type&&` · Project type: ${r.project_type}`}{r.sheet_reference && ` · Sheet ${r.sheet_reference}, SL ${r.sheet_serial}`}</p>{Array.isArray(r.selected_olympiads)&&r.selected_olympiads.length>0&&<p><strong>Olympiads:</strong> {r.selected_olympiads.join(", ")}</p>}
      <p>Contact phone: {r.contact_phone??"Not recorded (older registration)"}</p>
      {r.status==="registered"?<div className="grid w-full min-w-0 grid-cols-1 gap-5 xl:grid-cols-2"><ContactPhoneForm key={id+"-phone"} id={id} phone={r.contact_phone}/><AttendanceForm key={id} id={id} attendance={r.attendance} remarks={r.internal_remarks} revision={r.revision}/><CancelPlaceForm id={id}/></div>:<p>{r.status==="spot_pending"?"Legacy pending spot registration. Reconcile the payment record before making changes.":"This registration is cancelled."}</p>}</>;
  }else content=<PaperForm festivals={festivals}/>;
  return <AdminShell identity={identity} active="participants"><section className="space-y-5">
    <Link href="/admin/participants" className="underline">Back to participants</Link>
    <h1 className="text-3xl font-bold">{id?"Segment attendance":"Enter handwritten registration"}</h1>{content}
  </section></AdminShell>;
}
