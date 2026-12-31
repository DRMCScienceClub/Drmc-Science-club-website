import Link from "next/link";
import {notFound} from "next/navigation";
import {requireRole} from "@/lib/auth";
import {createSupabaseServerClient} from "@/lib/supabase/server";
import {RegistrationCardContent,type RegistrationCardData} from "@/components/features/registration-card";
import {PrintButton} from "@/app/(public)/festival-registration/card/[id]/print-button";
import "@/app/(public)/festival-registration/card/[id]/print.css";

export const metadata={robots:{index:false,follow:false}};

export default async function SpotParticipantCard({params}:{params:Promise<{number:string}>}){
  await requireRole(["editor","super_admin"],"/admin/participants/spot");
  const {number}=await params;
  if(!/^[A-Z0-9]{10,20}$/.test(number))notFound();
  const db=await createSupabaseServerClient();
  const {data:target,error:targetError}=await db.from("festival_registrations")
    .select("id,group_id,festival_id,segment_slug,registration_number,source,is_test,status")
    .eq("registration_number",number).eq("source","on_spot").eq("is_test",false).maybeSingle();
  if(targetError)throw new Error("Unable to load spot registration card.");
  if(!target)notFound();
  const leaderId=target.group_id??target.id;
  const [{data:members,error:membersError},{data:festival,error:festivalError}]=await Promise.all([
    db.from("festival_registrations").select("id,registration_number,participant_name,institution,grade,category,team_name,status,selected_olympiads")
      .eq("festival_id",target.festival_id).eq("segment_slug",target.segment_slug).eq("source","on_spot")
      .eq("is_test",false).or(`id.eq.${leaderId},group_id.eq.${leaderId}`),
    db.from("festivals").select("title,venue,data").eq("id",target.festival_id).maybeSingle(),
  ]);
  if(membersError||festivalError)throw new Error("Unable to load spot registration card details.");
  if(!festival||!members?.length)notFound();
  const ordered=[...members].sort((a,b)=>Number(b.id===leaderId)-Number(a.id===leaderId)||a.registration_number.localeCompare(b.registration_number));
  const selected=ordered.find(member=>member.id===target.id)??ordered[0];
  const card:RegistrationCardData={
    festival:festival.title,
    segment:festival.data?.segments?.find((segment:{slug:string})=>segment.slug===target.segment_slug)?.title??target.segment_slug,
    number:target.registration_number,team:ordered[0].team_name,
    status:ordered.some(member=>member.status==="cancelled")?"Cancelled":"Confirmed",
    venue:festival.venue??"",
    selectedOlympiads:Array.isArray(selected.selected_olympiads)?selected.selected_olympiads:[],
    members:[selected,...ordered.filter(member=>member.id!==selected.id)].map(member=>({
      name:member.participant_name,institution:member.institution,grade:member.grade,category:member.category,
      number:member.registration_number,isLeader:member.id===leaderId,
    })),
  };
  return <main className="registration-card-page mx-auto max-w-3xl space-y-6 px-4 py-10">
    <div className="flex flex-wrap gap-4 print:hidden"><Link href="/admin/participants/spot" className="font-bold text-science-700 underline">Back to spot registrations</Link><PrintButton/></div>
    <RegistrationCardContent card={card}/>
  </main>;
}
