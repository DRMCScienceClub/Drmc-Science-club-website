import "server-only";

import {createHash,randomBytes} from "node:crypto";
import {createSupabaseAdminClient} from "@/lib/supabase/admin";
import {ResendRegistrationEmailError,sendWithResend} from "@/lib/resend-registration-email-core";
import {configuredSiteOrigin} from "@/lib/site-origin";
import {caReferencePattern} from "@/lib/campus-ambassador";

export type CaEmailDelivery="accepted"|"failed"|"limited"|"verified"|"uncertain";
const tokenHash=(token:string)=>createHash("sha256").update(token).digest("hex");

export async function sendCaVerification(reference:string,email:string):Promise<CaEmailDelivery> {
  const client=createSupabaseAdminClient();
  const {data:app,error:readError}=await client.from("campus_ambassador_applications")
    .select("id,email,email_verified_at,email_verification_requested_at")
    .eq("reference_code",reference).eq("email",email.toLowerCase()).maybeSingle();
  if(readError){console.error("CA email verification lookup failed",{code:readError.code});return "failed";}
  if(!app)return "failed";
  if(app.email_verified_at)return "verified";
  const requested=app.email_verification_requested_at;
  if(requested&&Date.now()-new Date(requested).getTime()<60_000)return "limited";

  const token=randomBytes(32).toString("hex");
  const expires=new Date(Date.now()+24*60*60*1000).toISOString();
  let claim=client.from("campus_ambassador_applications").update({
    email_verification_token_hash:tokenHash(token),
    email_verification_expires_at:expires,
    email_verification_requested_at:new Date().toISOString(),
    email_verification_sent_at:null,
  }).eq("id",app.id).is("email_verified_at",null);
  claim=requested?claim.eq("email_verification_requested_at",requested):claim.is("email_verification_requested_at",null);
  const {data:claimed,error:claimError}=await claim.select("id").maybeSingle();
  if(claimError){console.error("CA email verification claim failed",{code:claimError.code});return "failed";}
  if(!claimed)return "limited";

  const apiKey=process.env.RESEND_API_KEY?.trim();
  const from=process.env.REGISTRATION_FROM_EMAIL?.trim();
  if(!apiKey||!from){console.error("CA email verification send failed",{category:"missing_configuration"});return "failed";}
  const url=new URL("/festival-registration/ca/verify",configuredSiteOrigin());
  url.searchParams.set("ref",reference);
  url.searchParams.set("token",token);
  try {
    await sendWithResend({apiKey,from,message:{
      to:email,subject:"Verify your Campus Ambassador email · DRMC Science Club",
      text:`Your Campus Ambassador application was received. Verify your email within 24 hours: ${url.toString()}\n\nIf you did not apply, ignore this email.`,
      html:`<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px;color:#102238"><h1 style="font-size:22px">Verify your Campus Ambassador email</h1><p>Your application was received. Confirm your email within 24 hours.</p><p><a href="${url.toString()}" style="display:inline-block;background:#075c80;color:white;padding:12px 18px;border-radius:8px;text-decoration:none">Verify email</a></p><p>If you did not apply, ignore this email.</p></div>`,
    }});
  } catch(error) {
    console.error("CA email verification send failed",{category:error instanceof ResendRegistrationEmailError?error.category:"network_error"});
    return "failed";
  }
  const {data:recorded,error:recordError}=await client.from("campus_ambassador_applications")
    .update({email_verification_sent_at:new Date().toISOString()})
    .eq("id",app.id).eq("email_verification_token_hash",tokenHash(token)).select("id").maybeSingle();
  if(recordError||!recorded){console.error("CA email verification delivery record failed",{code:recordError?.code??"not_recorded"});return "uncertain";}
  return "accepted";
}

export async function verifyCaEmail(reference:string,token:string):Promise<"verified"|"expired"|"unavailable"> {
  if(!caReferencePattern.test(reference)||!/^[a-f0-9]{64}$/.test(token))return "unavailable";
  const client=createSupabaseAdminClient();
  const {data,error}=await client.from("campus_ambassador_applications")
    .update({email_verified_at:new Date().toISOString(),email_verification_token_hash:null,email_verification_expires_at:null})
    .eq("reference_code",reference).eq("email_verification_token_hash",tokenHash(token))
    .gt("email_verification_expires_at",new Date().toISOString()).is("email_verified_at",null)
    .select("id").maybeSingle();
  if(error){console.error("CA email verification update failed",{code:error.code});return "unavailable";}
  return data?"verified":"expired";
}
