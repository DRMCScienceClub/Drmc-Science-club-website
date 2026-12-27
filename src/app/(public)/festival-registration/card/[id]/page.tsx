import {RegistrationCardContent,type RegistrationCardData} from "@/components/features/registration-card";
import Link from "next/link";
import {notFound} from "next/navigation";
import {headers} from "next/headers";
import {createSupabaseAdminClient} from "@/lib/supabase/admin";
import {lookupHash,lookupTokenHash} from "@/lib/registration-lookup";
import {PrintButton} from "./print-button";
import "./print.css";

export const dynamic="force-dynamic";
export const metadata={robots:{index:false,follow:false}};
export default async function RegistrationCard({params}:{params:Promise<{id:string}>}){
  const {id}=await params;
  let card:RegistrationCardData;
  if(/^[A-Z0-9]{10,20}$/.test(id)){
    const requestHeaders=await headers();
    const clientAddress=requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim()||requestHeaders.get("x-real-ip")?.trim()||"unknown";
    const {data,error}=await createSupabaseAdminClient().rpc("lookup_festival_card_by_number",{
      p_number:id,
      p_ip_key:lookupHash(`card-ip:${clientAddress}`),
      p_number_key:lookupHash(`card-number:${id}`),
    });
    if(error){console.error("Public registration card lookup failed",{code:error.code});throw new Error("Registration card lookup is temporarily unavailable.");}
    if(data?.state==="limited") return <main className="mx-auto max-w-3xl px-4 py-12"><h1 className="text-2xl font-bold">Please try again later</h1><p className="mt-3">Too many card lookups were requested. Please wait before trying again.</p><Link className="mt-5 inline-block font-bold text-science-700 underline" href="/festival-registration">Back to lookup</Link></main>;
    if(data?.state!=="found"||!data.card)notFound();
    card=data.card as RegistrationCardData;
  }else if(/^[0-9a-f-]{36}$/i.test(id)){
    // Preserve already-issued, email-authorized card links without weakening them.
    const token=await lookupTokenHash();
    if(!token)notFound();
    const {data,error}=await createSupabaseAdminClient().rpc("festival_lookup_card",{p_token_hash:token,p_id:id});
    if(error||!data)notFound();
    card=data as RegistrationCardData;
  }else notFound();
  return <main className="registration-card-page mx-auto max-w-3xl space-y-6 px-4 py-10">
    <div className="flex flex-wrap gap-4 print:hidden"><Link href="/festival-registration" className="font-bold text-science-700 underline">Back to registration lookup</Link><PrintButton/></div>
    <RegistrationCardContent card={card}/>
  </main>;
}
