"use server";

import { randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { confirmationContext, referenceHash, resendConfirmation } from "@/lib/registration-confirmation";
import { lookupCookie, lookupHash } from "@/lib/registration-lookup";

export async function getConfirmation(reference:string) {
  return confirmationContext(reference);
}

export async function resendConfirmationCode(reference:string,team=false) {
  if(!referenceHash(reference)) return {message:"This confirmation link is invalid.",context:null};
  const header=await headers();
  const ip=header.get("x-forwarded-for")?.split(",")[0]?.trim()||header.get("x-real-ip")||"unknown";
  try {
    const result=await resendConfirmation(reference,lookupHash(`confirmation-ip:${ip}`),team);
    const context=await confirmationContext(reference);
    const message=result.accepted
      ? `${result.accepted} email${result.accepted===1?" was":"s were"} accepted by the email provider. Check the inbox; delivery is not guaranteed.`
      : result.state==="cooldown"?"Please wait before requesting another code."
      : result.state==="limited"?"Too many requests. Please try again later."
      : result.failed?"Registration saved, but the email could not be sent. You can retry."
      : "No new code was sent. Check the current email or try again later.";
    return {message,context};
  } catch {return {message:"Email could not be sent right now. Your registration remains saved.",context:await confirmationContext(reference)};}
}

export async function verifyAndConfirmRegistration(reference:string,rawCode:string) {
  const hash=referenceHash(reference);
  const code=rawCode.trim();
  if(!hash||!/^[0-9]{6}$/.test(code))return {state:"invalid",message:"Enter the six-digit code from your email."};
  try {
    const token=randomBytes(32).toString("hex");
    const {data,error}=await createSupabaseAdminClient().rpc("confirm_festival_registration",{
      p_ref_hash:hash,
      p_code_hash:lookupHash(`festival-confirmation-code:${reference}:${code}`),
      p_token_hash:lookupHash(`token:${token}`),
    });
    if(error)return {state:"error",message:"Confirmation is unavailable right now. Please retry."};
    if(data==="confirmed") {
      (await cookies()).set(lookupCookie,token,{httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"strict",path:"/festival-registration",maxAge:1200});
      return {state:"confirmed",message:"Your email and participation are confirmed."};
    }
    if(data==="already_confirmed")return {state:data,message:"Your participation was already confirmed. Use Find my registration if you need a new card-access code."};
    if(data==="expired")return {state:data,message:"This code or participation deadline has expired. Request a new code if the participation deadline is still open."};
    if(data==="limited")return {state:data,message:"Too many incorrect attempts. Request a new code after the resend cooldown."};
    return {state:"invalid",message:"That code is incorrect or has expired. Check it or request a new one."};
  }catch{return {state:"error",message:"Confirmation is unavailable right now. Please retry."};}
}
