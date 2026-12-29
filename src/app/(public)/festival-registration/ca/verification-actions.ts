"use server";

import {sendCaVerification,verifyCaEmail} from "@/lib/ca-email-verification";
import {caReferenceSchema} from "@/lib/campus-ambassador";

export type CaVerificationState={message:string;ok:boolean};
export async function resendCaVerification(_previous:CaVerificationState,formData:FormData):Promise<CaVerificationState> {
  const parsed=caReferenceSchema.safeParse(String(formData.get("reference")??""));
  const email=String(formData.get("email")??"").trim().toLowerCase();
  if(!parsed.success||!/^\S+@\S+\.\S+$/.test(email)||email.length>254)return {ok:false,message:"Enter your CA reference and email address."};
  const result=await sendCaVerification(parsed.data,email);
  if(result==="accepted")return {ok:true,message:"The email provider accepted a new verification email. Check your inbox and spam folder."};
  if(result==="verified")return {ok:true,message:"This email is already verified."};
  if(result==="limited")return {ok:false,message:"Please wait a minute before requesting another email."};
  return {ok:false,message:"We couldn't send a verification email right now. Your application remains saved; please try again."};
}

export async function confirmCaEmail(_previous:CaVerificationState,formData:FormData):Promise<CaVerificationState> {
  const reference=String(formData.get("reference")??"");
  const token=String(formData.get("token")??"");
  const result=await verifyCaEmail(reference,token);
  if(result==="verified")return {ok:true,message:"Your email is verified and your Campus Ambassador registration is accepted. Your QR code is now available for ID card pickup at the festival."};
  if(result==="expired")return {ok:false,message:"This verification link has expired or has already been used. Request a new email if needed."};
  return {ok:false,message:"This verification link is unavailable."};
}
