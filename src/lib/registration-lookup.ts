import "server-only";
import {createHmac} from "node:crypto";
import {cookies} from "next/headers";
import nodemailer from "nodemailer";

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
async function sendRegistrationEmail(message:{to:string;subject:string;text:string;html:string}){
  const user=process.env.REGISTRATION_SMTP_USER?.trim().toLowerCase();
  const appPassword=process.env.REGISTRATION_SMTP_APP_PASSWORD?.replace(/\s/g,"");
  if(!user||!/^\S+@gmail\.com$/.test(user)||!appPassword||appPassword.length!==16)
    throw new Error("Registration Gmail SMTP is not configured.");
  const transporter=nodemailer.createTransport({
    host:"smtp.gmail.com",port:465,secure:true,
    auth:{user,pass:appPassword},
    connectionTimeout:10_000,greetingTimeout:10_000,socketTimeout:15_000,
  });
  const info=await transporter.sendMail({
    from:{name:"DRMC Science Club",address:user},...message,
  });
  if(!info.accepted?.some(address=>address.toLowerCase()===message.to.toLowerCase()))
    throw new Error("Registration email was not accepted by Gmail SMTP.");
}

const escapeHtml=(value:string)=>value.replace(/[&<>"']/g,character=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[character]!);

export async function sendConfirmationCode(input:{email:string;code:string;festival:string;segment:string;number:string;team:string;codeExpiry:string;participationDeadline:string;reference:string}){
  const base=process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/,"");
  if(!base || !/^https?:\/\/[^/]+$/.test(base)) throw new Error("Site URL is not configured for confirmation emails.");
  const link=`${base}/festival-registration/confirm?ref=${encodeURIComponent(input.reference)}`;
  const codeExpires=new Date(input.codeExpiry).toLocaleString("en-BD",{timeZone:"Asia/Dhaka",dateStyle:"medium",timeStyle:"short"});
  const deadline=new Date(input.participationDeadline).toLocaleString("en-BD",{timeZone:"Asia/Dhaka",dateStyle:"medium",timeStyle:"short"});
  const detail=`${input.festival} · ${input.segment}${input.team?` · ${input.team}`:""}`;
  await sendRegistrationEmail({to:input.email,
    subject:`Confirm your DRMC Science Club registration ${input.number}`,
    text:`Your registration was received for ${detail}.\nRegistration number: ${input.number}\n\nYour six-digit code: ${input.code}\nCode expires: ${codeExpires} (Dhaka time).\nParticipation confirmation deadline: ${deadline} (Dhaka time).\n\nOpen ${link} and enter the code to verify your email and accept this specific participation. The code is not in the link. If you did not request or recognize this registration, ignore this email.`,
    html:`<div style="background:#eef6fb;padding:32px 16px;font-family:Arial,sans-serif;color:#102238"><div style="max-width:520px;margin:auto;background:#fff;border:1px solid #c9dbe8;border-radius:18px;padding:32px"><p style="color:#087d98;font-size:12px;font-weight:700;letter-spacing:2px;text-transform:uppercase">DRMC Science Club</p><h1 style="font-size:25px">Confirm your festival registration</h1><p>${escapeHtml(detail)}</p><p>Registration number: <strong>${escapeHtml(input.number)}</strong></p><p style="font-size:36px;font-weight:800;letter-spacing:8px;color:#075c80">${input.code}</p><p>Code expires: ${escapeHtml(codeExpires)} (Dhaka time).</p><p>Confirm your participation by: ${escapeHtml(deadline)} (Dhaka time).</p><p><a href="${escapeHtml(link)}" style="color:#075c80;font-weight:700">Open confirmation page</a></p><p>Entering this code verifies your email and confirms that you accept this specific participation. Each teammate must use their own email and code.</p><p style="font-size:13px;color:#5b6b78;border-top:1px solid #d9e5ed;padding-top:18px">If you did not request or recognize this registration, ignore this email.</p></div></div>`,
  });
}
