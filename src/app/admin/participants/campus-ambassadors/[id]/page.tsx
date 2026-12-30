import Link from "next/link";
import Image from "next/image";
import {notFound} from "next/navigation";
import {requireRole} from "@/lib/auth";
import {createSupabaseAdminClient} from "@/lib/supabase/admin";
import {createSupabaseServerClient} from "@/lib/supabase/server";
import {AdminShell} from "@/app/admin/_components/admin-shell";
import {CaAwardForm} from "../award-form";
import {CaDeleteForm} from "../delete-form";
import {z} from "zod";
import {caReferralCounts} from "@/lib/campus-ambassador";

export default async function CaApplicationDetail({params}:{params:Promise<{id:string}>}) {
  const identity=await requireRole(["editor","executive_admin","super_admin"],"/admin/participants/campus-ambassadors");
  const {id}=await params;
  if(!z.uuid().safeParse(id).success)notFound();
  const client=createSupabaseAdminClient();
  const registrationClient=await createSupabaseServerClient();
  const {data:app,error}=await client.from("campus_ambassador_applications").select("id,festival_id,reference_code,applicant_name,email,email_verified_at,desk_verified_at,phone,institution,facebook_url,previous_ambassador,willing_to_promote,motivation,created_at").eq("id",id).maybeSingle();
  if(error||!app)notFound();
  const [{data:festival},{data:award,error:awardError}]=await Promise.all([
    client.from("festivals").select("title").eq("id",app.festival_id).maybeSingle(),
    client.from("campus_ambassador_awards").select("award,status").eq("application_id",id).maybeSingle(),
  ]);
  if(awardError)throw new Error("Unable to load CA result.");
  const referrals:Array<{id:string;ca_application_id:string|null;participant_key:string|null;registration_number:string;participant_name:string;segment_slug:string;status:string;is_test:boolean}>=[];
  for(let offset=0;;offset+=500){
    const {data,error}=await registrationClient.from("festival_registrations")
      .select("id,ca_application_id,participant_key,registration_number,participant_name,segment_slug,status,is_test")
      .eq("ca_application_id",id).order("created_at",{ascending:false}).range(offset,offset+499);
    if(error){console.error("CA referral detail query failed",{code:error.code,message:error.message});throw new Error("Unable to load CA referrals.");}
    referrals.push(...data);
    if(data.length<500)break;
  }
  return <AdminShell identity={identity} active="campus-ambassadors"><div className="max-w-5xl space-y-6">
    <Link href="/admin/participants/campus-ambassadors" className="font-bold text-science-700 underline">Back to Campus Ambassadors</Link>
    <div><h1 className="text-3xl font-extrabold">{app.applicant_name}</h1><p className="mt-2">{festival?.title??"Festival"} · {app.reference_code}</p><p className="mt-2 font-bold text-teal-700">{caReferralCounts(referrals??[]).get(id)??0} confirmed, non-test participants referred</p></div>
    <p>{app.desk_verified_at?"ID pickup verified · "+new Date(app.desk_verified_at).toLocaleString("en-BD",{timeZone:"Asia/Dhaka"})+" (Dhaka)":"ID pickup not verified"}</p>
    <section className="grid gap-6 rounded-2xl border border-surface-border p-5 sm:grid-cols-[12rem_1fr]">
      <Image unoptimized src={`/api/admin/campus-ambassadors/photo/${id}`} alt={`Applicant photo for ${app.applicant_name}`} width={192} height={192} className="aspect-square w-full rounded-xl border border-surface-border object-cover"/>
      <dl className="grid min-w-0 gap-4 sm:grid-cols-2">
        <div><dt className="text-sm text-slate-500">Institution</dt><dd className="break-words font-semibold">{app.institution}</dd></div>
        <div><dt className="text-sm text-slate-500">Email</dt><dd className="break-all font-semibold">{app.email}</dd><dd className="text-sm">{app.email_verified_at?"Registration accepted · email verified":"Registration pending · email not verified"}</dd></div>
        <div><dt className="text-sm text-slate-500">WhatsApp phone</dt><dd className="font-semibold">{app.phone}</dd></div>
        <div><dt className="text-sm text-slate-500">Facebook profile</dt><dd className="break-all"><a href={app.facebook_url} target="_blank" rel="noopener noreferrer" className="text-science-700 underline">Open profile ↗</a></dd></div>
        <div><dt className="text-sm text-slate-500">Previously a CA</dt><dd>{app.previous_ambassador?"Yes":"No"}</dd></div>
        <div><dt className="text-sm text-slate-500">Can promote on campus</dt><dd>{app.willing_to_promote?"Yes":"No"}</dd></div>
        <div className="sm:col-span-2"><dt className="text-sm text-slate-500">Why they want to become a CA</dt><dd className="mt-1 whitespace-pre-wrap">{app.motivation}</dd></div>
      </dl>
    </section>
    <CaAwardForm id={id} emailVerified={!!app.email_verified_at} award={award?.award??""} published={award?.status==="published"}/>
    <section className="rounded-2xl border border-surface-border p-5"><h2 className="text-lg font-bold">Referred registrations ({referrals?.length??0})</h2>{!referrals?.length?<p className="mt-3 text-slate-600">No participant registrations have used this reference yet.</p>:<ul className="mt-3 space-y-2">{referrals.map(row=><li key={row.id} className="rounded-lg border border-surface-border p-3"><strong>{row.participant_name}</strong><span className="ml-2 text-sm">{row.registration_number} · {row.segment_slug} · {row.status}{row.is_test?" · TEST":""}</span></li>)}</ul>}</section>
    {identity.role==="super_admin"&&<CaDeleteForm id={id} reference={app.reference_code} referrals={referrals.length} award={award?.award??null}/>}
  </div></AdminShell>;
}
