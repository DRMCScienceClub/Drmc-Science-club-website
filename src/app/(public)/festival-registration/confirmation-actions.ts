"use server";

import { randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { confirmationContext, issueLocalTestCode, localTestCookieValue, referenceHash, resendConfirmation, verifyPendingConfirmation } from "@/lib/registration-confirmation";
import { lookupCookie, lookupHash } from "@/lib/registration-lookup";
import { isLocalDevelopmentRequest, localTestCodeHashInput, LOCAL_TEST_CODE, LOCAL_TEST_COOKIE } from "@/lib/local-registration-test";

async function hasLocalTestReference(reference:string) {
  if(!isLocalDevelopmentRequest(process.env.NODE_ENV,(await headers()).get("host"))) return false;
  return (await cookies()).get(LOCAL_TEST_COOKIE)?.value===localTestCookieValue(reference);
}

export async function getConfirmation(reference:string) {
  return confirmationContext(reference);
}

export async function resendConfirmationCode(reference:string,team=false) {
  if(!referenceHash(reference)) return {message:"This confirmation link is invalid.",context:null};
  const header=await headers();
  const ip=header.get("x-forwarded-for")?.split(",")[0]?.trim()||header.get("x-real-ip")||"unknown";
  try {
    if(!team&&await hasLocalTestReference(reference)) {
      const state=await issueLocalTestCode(reference,lookupHash(`confirmation-ip:${ip}`));
      const context=await confirmationContext(reference);
      const message=state==="ready"?"Local test code 000000 is ready. No email was sent."
        :state==="cooldown"?"Please wait before requesting another local test code."
        :state==="limited"?"Too many requests. Please try again later."
        :"Could not prepare a local test code. Please try again.";
      return {message,context};
    }
    const result=await resendConfirmation(reference,lookupHash(`confirmation-ip:${ip}`),team);
    const context=await confirmationContext(reference);
    const message=result.accepted
      ? "A new verification code has been sent. Use the latest code."
      : result.state==="cooldown"?"Please wait before requesting another code."
      : result.state==="limited"?"Too many requests. Please try again later."
      : result.failed?"We couldn’t send your code. Your details are saved temporarily. Please try again."
      : "No new code was sent. Check the current email or try again later.";
    return {message,context};
  } catch {return {message:"We couldn’t send your code. Your details are saved temporarily. Please try again.",context:await confirmationContext(reference)};}
}

export async function verifyAndConfirmRegistration(reference:string,rawCode:string) {
  const hash=referenceHash(reference);
  const code=rawCode.trim();
  if(!hash||!/^[0-9]{6}$/.test(code))return {state:"invalid",message:"Enter the six-digit code from your email."};
  try {
    const token=randomBytes(32).toString("hex");
    const localTest=code===LOCAL_TEST_CODE && await hasLocalTestReference(reference);
    const codeHash=lookupHash(localTest?localTestCodeHashInput(reference):`festival-confirmation-code:${reference}:${code}`),tokenHash=lookupHash(`token:${token}`);
    const pending=await verifyPendingConfirmation(reference,codeHash,tokenHash);
    const {data,error}=pending!==null?{data:pending,error:null}:await createSupabaseAdminClient().rpc("confirm_festival_registration",{
      p_ref_hash:hash,p_code_hash:codeHash,p_token_hash:tokenHash,
    });
    if(error)return {state:"error",message:"Confirmation is unavailable right now. Please retry."};
    if(data==="confirmed") {
      (await cookies()).set(lookupCookie,token,{httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"strict",path:"/festival-registration",maxAge:1200});
      return {state:"confirmed",message:"Your email and participation are confirmed."};
    }
    if(data==="already_confirmed")return {state:data,message:"Your participation was already confirmed. Use its registration number to find the read-only card."};
    if(data==="waiting")return {state:data,message:"Your email is verified. The registration number will be assigned after every teammate verifies their email."};
    if(data==="already_registered")return {state:data,message:"A confirmed registration already exists for this segment. Find your registration using its number or contact the organizers."};
    if(data==="unavailable")return {state:data,message:"We could not complete registration right now. Please retry or contact the organizers."};
    if(data==="expired")return {state:data,message:"Your code has expired. Request a new code to continue."};
    if(data==="limited")return {state:data,message:"Too many incorrect attempts. Request a new code after the resend cooldown."};
    return {state:"invalid",message:"That code is incorrect. Please check it and try again."};
  }catch{return {state:"error",message:"Confirmation is unavailable right now. Please retry."};}
}
