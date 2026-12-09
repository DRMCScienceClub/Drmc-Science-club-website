"use server";
import {randomBytes,randomInt} from "node:crypto";
import {cookies,headers} from "next/headers";
import {z} from "zod";
import {createSupabaseAdminClient} from "@/lib/supabase/admin";
import {lookupCookie,lookupHash,lookupTokenHash,normalizeEmail,sendLookupCode} from "@/lib/registration-lookup";

const emailSchema=z.email().max(254);
const generic="If the address can receive mail, a verification code will arrive shortly.";
export async function requestLookupCode(raw:string){
  const email=normalizeEmail(raw);
  if(!emailSchema.safeParse(email).success)return {ok:false,message:"Enter a valid email address."};
  try{
    const existing=await lookupTokenHash();
    if(existing){
      const {data:authorizedEmail}=await createSupabaseAdminClient().rpc("festival_lookup_email",{p_token_hash:existing});
      if(authorizedEmail===email)return {ok:true,verified:true,message:"Your recent email verification is still valid."};
    }
    await clearLookup();
    const header=await headers();
    const ip=header.get("x-forwarded-for")?.split(",")[0]?.trim()||header.get("x-real-ip")||"unknown";
    const code=String(randomInt(0,1_000_000)).padStart(6,"0");
    const emailKey=lookupHash(`email:${email}`),codeHash=lookupHash(`code:${email}:${code}`);
    const client=createSupabaseAdminClient();
    const {data,error}=await client.rpc("request_festival_lookup",{
      p_email:email,p_email_key:emailKey,p_ip_key:lookupHash(`ip:${ip}`),
      p_code_hash:codeHash,
    });
    if(error)return {ok:false,message:"Verification is unavailable right now. Please try again later."};
    if(data){
      try{await sendLookupCode(email,code);}
      catch{
        await client.from("festival_lookup_challenges").update({consumed_at:new Date().toISOString()})
          .eq("email_key",emailKey).eq("code_hash",codeHash).is("consumed_at",null);
        return {ok:false,message:"We could not send a verification code right now. Please try again later."};
      }
    }
    return {ok:true,message:generic};
  }catch{return {ok:false,message:"Verification is unavailable right now. Please try again later."};}
}
export async function verifyLookupCode(raw:string,rawCode:string){
  const email=normalizeEmail(raw),code=rawCode.trim();
  if(!emailSchema.safeParse(email).success||!/^[0-9]{6}$/.test(code))return {ok:false,message:"Enter the six-digit verification code."};
  try{
    await clearLookup();
    const token=randomBytes(32).toString("hex");
    const {data,error}=await createSupabaseAdminClient().rpc("verify_festival_lookup",{
      p_email_key:lookupHash(`email:${email}`),p_code_hash:lookupHash(`code:${email}:${code}`),
      p_token_hash:lookupHash(`token:${token}`),
    });
    if(error||!data)return {ok:false,message:"Code invalid or expired. Check it or request a new one."};
    (await cookies()).set(lookupCookie,token,{httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"strict",path:"/festival-registration",maxAge:1200});
    return {ok:true,message:"Email verified."};
  }catch{return {ok:false,message:"Verification is unavailable right now."};}
}
export async function clearLookup(){
  const hash=await lookupTokenHash();
  if(hash)await createSupabaseAdminClient().from("festival_lookup_grants").delete().eq("token_hash",hash);
  (await cookies()).set(lookupCookie,"",{httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"strict",path:"/festival-registration",maxAge:0});
}
export async function getLookupRows(number?:string){
  const hash=await lookupTokenHash();
  if(!hash)return {ok:false,rows:[]};
  const {data,error}=await createSupabaseAdminClient().rpc("festival_lookup_rows",{p_token_hash:hash,p_number:number?.trim().slice(0,40)||null});
  return {ok:!error,rows:Array.isArray(data)?data:[]};
}
export async function respondToPlace(id:string,accept:boolean){
  if(!z.uuid().safeParse(id).success)return {message:"Invalid registration."};
  const hash=await lookupTokenHash();
  if(!hash)return {message:"Verify your email first."};
  const {data,error}=await createSupabaseAdminClient().rpc("festival_lookup_respond",{p_token_hash:hash,p_id:id,p_accept:accept});
  if(error||!data)return {message:"This invitation could not be updated. It may have expired."};
  return {message:accept?"Your participation is confirmed.":"The team place was declined."};
}
