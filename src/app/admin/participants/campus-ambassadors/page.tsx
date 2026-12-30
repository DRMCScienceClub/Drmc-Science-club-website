import Link from "next/link";
import {requireRole} from "@/lib/auth";
import {createSupabaseAdminClient} from "@/lib/supabase/admin";
import {createSupabaseServerClient} from "@/lib/supabase/server";
import {AdminShell} from "@/app/admin/_components/admin-shell";
import {AdminSelect} from "@/app/admin/_components/admin-select";
import {caReferralCounts} from "@/lib/campus-ambassador";

export default async function CampusAmbassadorsPage({searchParams}:{searchParams:Promise<{festival?:string;status?:string;q?:string;deleted?:string;photo_cleanup?:string}>}) {
  const identity=await requireRole(["editor","executive_admin","super_admin"],"/admin/participants/campus-ambassadors");
  const filters=await searchParams;
  const client=createSupabaseAdminClient();
  const registrationClient=await createSupabaseServerClient();
  const {data:festivals,error:festivalError}=await client.from("festivals").select("id,title,slug").order("starts_at",{ascending:false});
  if(festivalError)throw new Error("Unable to load festivals.");
  const apps: Array<{id:string;festival_id:string;reference_code:string;applicant_name:string;institution:string;status:string;email_verified_at:string|null;created_at:string}>=[];
  let offset=0;
  for(;;){
    let query=client.from("campus_ambassador_applications").select("id,festival_id,reference_code,applicant_name,institution,status,email_verified_at,created_at").order("created_at",{ascending:false}).range(offset,offset+499);
    if(filters.festival)query=query.eq("festival_id",filters.festival);
    if(["pending","in_review","approved","rejected"].includes(filters.status??""))query=query.eq("status",filters.status!);
    const {data,error}=await query;
    if(error)throw new Error("Unable to load Campus Ambassador applications.");
    apps.push(...data);
    if(data.length<500)break;
    offset+=data.length;
  }
  const q=(filters.q??"").trim().toLowerCase().slice(0,100);
  const shown=apps.filter(app=>!q||[app.applicant_name,app.institution,app.reference_code].some(value=>value.toLowerCase().includes(q)));
  const referred:Array<{id:string;ca_application_id:string|null;participant_key:string|null;status:string;is_test:boolean}>=[];
  for(let start=0;;start+=500){
    const {data,error}=await registrationClient.from("festival_registrations")
      .select("id,ca_application_id,participant_key,status,is_test")
      .not("ca_application_id","is",null).eq("status","registered").eq("is_test",false)
      .order("id").range(start,start+499);
    if(error){console.error("CA referral count query failed",{code:error.code,message:error.message});throw new Error("Unable to load CA referral counts.");}
    referred.push(...data);
    if(data.length<500)break;
  }
  const referralCounts=caReferralCounts(referred);
  const festivalNames=new Map((festivals??[]).map(festival=>[festival.id,festival.title]));
  return <AdminShell identity={identity} active="campus-ambassadors"><div className="space-y-5"><div><Link href="/admin/participants" className="text-sm font-bold text-science-700 underline">Back to participants</Link><h1 className="mt-2 text-3xl font-extrabold">Campus Ambassadors</h1><p className="mt-2 text-slate-600">Private applications, review status, and referred participant registrations.</p></div>
    {filters.deleted==="1"&&<p role="status" className="rounded-xl border border-teal-500 p-3 text-sm font-semibold">CA application deleted. Referred participant registrations were preserved.{filters.photo_cleanup==="pending"&&" Private photo cleanup failed; ask a superadmin to check server logs and remove the orphaned file."}</p>}
    <form className="grid gap-3 rounded-2xl border border-surface-border p-4 sm:grid-cols-[1fr_1fr_2fr_auto]">
      <div className="min-w-0">Festival<div className="mt-1"><AdminSelect name="festival" label="Festival" defaultValue={filters.festival??""} options={[{value:"",label:"All festivals"},...(festivals??[]).map(f=>({value:f.id,label:f.title}))]}/></div></div>
      <div className="min-w-0">Status<div className="mt-1"><AdminSelect name="status" label="Status" defaultValue={filters.status??""} options={[{value:"",label:"All statuses"},{value:"pending",label:"Pending"},{value:"in_review",label:"In review"},{value:"approved",label:"Approved"},{value:"rejected",label:"Rejected"}]}/></div></div>
      <label>Search name, institution or reference<input name="q" defaultValue={filters.q??""} className="mt-1 block min-h-11 w-full rounded-lg border border-surface-border bg-surface px-3"/></label>
      <button className="min-h-11 self-end rounded-lg bg-science-700 px-4 font-bold text-white">Filter</button>
    </form>
    {!shown.length?<p className="rounded-2xl border border-surface-border p-5">No Campus Ambassador applications match these filters.</p>:<ul className="grid gap-3">{shown.map(app=><li key={app.id} className="rounded-2xl border border-surface-border p-4"><div className="flex flex-wrap items-center justify-between gap-2"><Link href={`/admin/participants/campus-ambassadors/${app.id}`} className="font-bold text-science-700 underline">{app.applicant_name}</Link><span className="rounded-full border border-surface-border px-3 py-1 text-xs font-bold">{referralCounts.get(app.id)??0} referred participant{referralCounts.get(app.id)===1?"":"s"}</span></div><p className="mt-1 break-words text-sm">{app.institution} · {festivalNames.get(app.festival_id)??"Festival"}</p><p className="mt-1 text-sm">{app.reference_code} · {app.email_verified_at?"Email verified":"Pending email verification"} · Review: {app.status.replace("_"," ")} · {new Date(app.created_at).toLocaleDateString("en-BD")}</p></li>)}</ul>}
  </div></AdminShell>;
}
