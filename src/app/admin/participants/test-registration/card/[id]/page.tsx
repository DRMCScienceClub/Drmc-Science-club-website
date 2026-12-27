import Link from "next/link";
import {notFound} from "next/navigation";
import {z} from "zod";
import {requireRole} from "@/lib/auth";
import {createSupabaseServerClient} from "@/lib/supabase/server";
import {RegistrationCardContent} from "@/components/features/registration-card";
import {PrintButton} from "@/app/(public)/festival-registration/card/[id]/print-button";
import "@/app/(public)/festival-registration/card/[id]/print.css";

export default async function TestCard({params}:{params:Promise<{id:string}>}){
  await requireRole(["editor","super_admin"],"/admin/participants");
  const {id}=await params;if(!z.uuid().safeParse(id).success)notFound();
  const db=await createSupabaseServerClient();
  const {data:target,error}=await db.from("festival_registrations").select("id,group_id,festival_id,segment_slug,registration_number,is_test").eq("id",id).eq("is_test",true).maybeSingle();
  if(error)throw new Error("Unable to load TEST card.");if(!target)notFound();
  const root=target.group_id??target.id;
  const {data:members,error:memberError}=await db.from("festival_registrations").select("id,participant_name,institution,grade,category,team_name,status").eq("is_test",true).or(`id.eq.${root},group_id.eq.${root}`).order("registration_number");
  const {data:festival,error:festivalError}=await db.from("festivals").select("title,venue,data").eq("id",target.festival_id).maybeSingle();
  if(memberError||festivalError)throw new Error("Unable to load TEST card details.");if(!festival||!members?.length)notFound();
  members.sort((a,b)=>Number(b.id===root)-Number(a.id===root));
  const card={festival:festival.title,segment:festival.data?.segments?.find((s:{slug:string})=>s.slug===target.segment_slug)?.title??target.segment_slug,number:target.registration_number,team:members[0].team_name,status:members.some(m=>m.status==="cancelled")?"Cancelled TEST":"TEST — ready for admin testing",venue:festival.venue??"",members:members.map(m=>({name:m.participant_name,institution:m.institution,grade:m.grade,category:m.category}))};
  return <main className="registration-card-page mx-auto max-w-3xl space-y-6 px-4 py-10"><div className="flex flex-wrap gap-4 print:hidden"><Link className="font-bold underline" href="/admin/participants">Back to participants</Link><PrintButton/></div><RegistrationCardContent card={card} isTest/></main>;
}
