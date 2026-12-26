import "server-only";
import {createHmac} from "node:crypto";
import {cookies} from "next/headers";
import { participantConfirmationUrl } from "@/lib/site-origin";
import {ResendRegistrationEmailError, sendWithResend, type RegistrationEmailMessage} from "@/lib/resend-registration-email-core";

export const lookupCookie="festival_lookup";
export function lookupHash(value:string){
  const secret=process.env.REGISTRATION_LOOKUP_SECRET;
  if(!secret || secret.length<32) throw new Error("REGISTRATION_LOOKUP_SECRET must be at least 32 characters.");
  return createHmac("sha256",secret).update(value).digest("hex");
}
export async function lookupTokenHash(){
  const token=(await cookies()).get(lookupCookie)?.value;
  return token && /^[a-f0-9]{64}$/.test(token)?lookupHash(`token:${token}`):null;
}
async function sendRegistrationEmail(message:RegistrationEmailMessage){
  const apiKey=process.env.RESEND_API_KEY?.trim();
  const from=process.env.REGISTRATION_FROM_EMAIL?.trim();
  if(!apiKey||!from){
    console.error("[registration-email] send failed",{category:"missing_configuration"});
    throw new Error("Registration email could not be sent.");
  }
  try {
    await sendWithResend({apiKey,from,message});
  } catch(error) {
    const category=error instanceof ResendRegistrationEmailError?error.category:"network_error";
    console.error("[registration-email] send failed",{category});
    throw new Error("Registration email could not be sent.");
  }
}

const escapeHtml=(value:string)=>value.replace(/[&<>"']/g,character=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[character]!);

export async function sendConfirmationCode(input:{email:string;code:string;festival:string;segment:string;number:string|null;team:string;codeExpiry:string;participationDeadline:string;reference:string}){
  const link=participantConfirmationUrl(input.reference);
  const codeExpires=new Date(input.codeExpiry).toLocaleString("en-BD",{timeZone:"Asia/Dhaka",dateStyle:"medium",timeStyle:"short"});
  const deadline=new Date(input.participationDeadline).toLocaleString("en-BD",{timeZone:"Asia/Dhaka",dateStyle:"medium",timeStyle:"short"});
  const detail=`${input.festival} · ${input.segment}${input.team?` · ${input.team}`:""}`;
  await sendRegistrationEmail({to:input.email,
    subject:"Confirm your DRMC Science Club registration",
    text:`Your registration request was received for ${detail}. No registration number is assigned until verification is complete.\n\nYour six-digit code: ${input.code}\nCode expires: ${codeExpires} (Dhaka time).\nConfirm your participation by: ${deadline} (Dhaka time).\n\nOpen ${link} and enter the code. Each teammate must verify their own email. If you did not request this, ignore this email.`,
    html:`<div style="background:#eef6fb;padding:32px 16px;font-family:Arial,sans-serif;color:#102238"><div style="max-width:520px;margin:auto;background:#fff;border:1px solid #c9dbe8;border-radius:18px;padding:32px"><p style="color:#087d98;font-size:12px;font-weight:700;letter-spacing:2px;text-transform:uppercase">DRMC Science Club</p><h1 style="font-size:25px">Confirm your festival registration</h1><p>${escapeHtml(detail)}</p><p>Your registration number will be assigned after verification.</p><p style="font-size:36px;font-weight:800;letter-spacing:8px;color:#075c80">${input.code}</p><p>Code expires: ${escapeHtml(codeExpires)} (Dhaka time).</p><p>Confirm your participation by: ${escapeHtml(deadline)} (Dhaka time).</p><p><a href="${escapeHtml(link)}" style="color:#075c80;font-weight:700">Open confirmation page</a></p><p>Each teammate must verify their own email. If you did not request this, ignore this email.</p></div></div>`,
  });
}
