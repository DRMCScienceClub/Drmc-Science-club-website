"use server";

import {headers} from "next/headers";
import {createSupabaseAdminClient} from "@/lib/supabase/admin";
import {lookupHash} from "@/lib/registration-lookup";

type Kind="email"|"phone"|"ca_email"|"ca_phone";
type Row={festival:string;segment:string;participant:string;team:string;category:string;number:string;status:string;kind?:"ca"};
const generic="We could not show cards for this search. Check your entry or try again later.";

function normalize(kind:Kind,value:string){
  const trimmed=value.trim();
  if(kind==="email"||kind==="ca_email"){
    const email=trimmed.toLowerCase();
    return email.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)?email:null;
  }
  const phone=trimmed.replace(/[\s-]/g,"");
  const normalized=phone.startsWith("01")?`+88${phone}`:phone;
  return /^\+8801[3-9][0-9]{8}$/.test(normalized)?normalized:null;
}

export async function searchRegistrationCards(kind:Kind,raw:string,page:number){
  if(!["email","phone","ca_email","ca_phone"].includes(kind)||typeof raw!=="string"||raw.length>320||!Number.isInteger(page)||page<0||page>7)
    return {ok:false,message:generic,rows:[] as Row[],hasMore:false};
  const lookup=normalize(kind,raw);
  if(!lookup)return {ok:false,message:generic,rows:[] as Row[],hasMore:false};
  try{
    const requestHeaders=await headers();
    const address=requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim()||requestHeaders.get("x-real-ip")?.trim()||"unknown";
    const isCa=kind.startsWith("ca_");
    const contactKind=kind.endsWith("email")?"email":"phone";
    const {data,error}=await createSupabaseAdminClient().rpc(isCa?"lookup_campus_ambassador_by_contact":"lookup_festival_cards_by_contact",{
      p_kind:contactKind,p_lookup:lookup,p_page:page,
      p_ip_key:lookupHash(`card-ip:${address}`),
      p_lookup_key:lookupHash(`card-contact:${kind}:${lookup}`),
    });
    if(error){console.error("Registration contact lookup failed",{code:error.code});return {ok:false,message:generic,rows:[] as Row[],hasMore:false};}
    if(data?.state!=="ready"||!Array.isArray(data.rows))return {ok:false,message:generic,rows:[] as Row[],hasMore:false};
    return {ok:true,message:"",rows:data.rows as Row[],hasMore:data.hasMore===true&&page<7};
  }catch{
    return {ok:false,message:generic,rows:[] as Row[],hasMore:false};
  }
}
