"use server";

import {createHmac} from "node:crypto";
import {headers} from "next/headers";
import {z} from "zod";
import {createSupabaseAdminClient} from "@/lib/supabase/admin";
import {registrationClasses,registrationCategories,validateRegistrationSelection} from "@/lib/segment-registration";
import {normalizeContactPhone} from "@/lib/registration-phone";
import {ensureConfirmationReference,sendInitialConfirmations} from "@/lib/registration-confirmation";
import {lookupHash} from "@/lib/registration-lookup";

const member = z.object({
  name:z.string().trim().min(2).max(120), institution:z.string().trim().min(2).max(180),
  grade:z.enum(registrationClasses),category:z.union([z.literal(""),z.enum(registrationCategories)]), email:z.string().trim().email().max(254).transform(value=>value.toLowerCase()),
  phone:z.string().trim().max(24),
});
const submission=z.object({festival:z.string().min(1).max(200),segment:z.string().min(1).max(200),
  team:z.string().trim().max(100),projectType:z.string().max(40).default(""),request:z.uuid(),members:z.array(member).min(1).max(100),
  confirmed:z.literal(true),website:z.string().max(500).default("")});

export async function registerParticipant(input:unknown) {
  const result=submission.safeParse(input);
  if(!result.success) {
    const issue=result.error.issues[0];
    const singleParticipant=Array.isArray(input) ? false : typeof input==="object" && input!==null && "members" in input && Array.isArray(input.members) && input.members.length===1;
    const prefix=issue.path[0]==="members" && typeof issue.path[1]==="number" ? `Participant${singleParticipant?"":` ${issue.path[1]+1}`}: ` : "";
    return {message:prefix+"Check "+String(issue.path.at(-1))+". "+issue.message};
  }
  const entry=result.data;
  const client=createSupabaseAdminClient();
  const {data:festivalRow,error:festivalError}=await client.from("festivals").select("data").eq("slug",entry.festival).maybeSingle();
  if(festivalError || !festivalRow) return {message:"Registration is temporarily unavailable. Please try again later."};
  const festivalData=festivalRow.data as {segments?:Array<Record<string,unknown>>};
  const settings=festivalData?.segments?.find(segment=>segment.slug===entry.segment);
  if(!settings) return {message:"Registration is unavailable for this segment."};
  const selectionError=validateRegistrationSelection(settings,entry.members,entry.projectType);
  if(selectionError) return {message:selectionError==="invalid_project_type"?"Choose a project type available for this Project Display category.":"The selected class or category is not eligible for this segment."};
  const phones=entry.members.map(member=>member.phone ? normalizeContactPhone(member.phone) : null);
  if(!phones[0]) return {message:"Contact phone number is required. Enter a valid Bangladesh mobile number (01XXXXXXXXX or +8801XXXXXXXXX)."};
  if(phones.some((phone,index)=>entry.members[index].phone && !phone)) return {message:"Enter a valid Bangladesh mobile number for each contact phone number provided."};
  if(entry.website.trim()) return {message:"Registration could not be confirmed."};
  const duplicateKeys=entry.members.map(m=>JSON.stringify([m.name.trim().normalize("NFKC").replace(/\s+/g," ").toLowerCase(),m.institution.trim().normalize("NFKC").replace(/\s+/g," ").toLowerCase(),m.grade]));
  if(new Set(duplicateKeys).size!==duplicateKeys.length) return {message:"The same participant appears more than once in this team."};
  const duplicateEmailIndex=entry.members.findIndex((member,index)=>entry.members.findIndex(other=>other.email===member.email)!==index);
  if(duplicateEmailIndex>=0) return {message:`Participant ${duplicateEmailIndex+1} uses an email already entered in this team.`};
  try {
    const secret=process.env.SUPABASE_SERVICE_ROLE_KEY;
    if(!secret) throw new Error();
    const hash=(text:string)=>createHmac("sha256",secret).update(text).digest("hex");
    const requestHeaders=await headers();
    const address=requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() || requestHeaders.get("x-real-ip") || "unknown";
    const members=entry.members.map((m,index)=>{
      const email=m.email;
      const name=m.name.normalize("NFKC").replace(/\s+/g," ").toLowerCase();
      const identity=[entry.festival,entry.segment,email,entry.request];
      return {...m,projectType:entry.projectType,phone:phones[index],email,identity:hash(JSON.stringify(identity)),person:hash(JSON.stringify(["participant",email,name]))};
    });
    const {data:wasExisting,error:existingError}=await client.rpc("festival_registration_request_exists",{p_request:entry.request});
    if(existingError) return {message:"Registration is temporarily unavailable. Please try again later."};
    const {data,error}=await client.rpc("register_festival_roster",{
      p_festival:entry.festival,p_segment:entry.segment,p_team:entry.team,p_members:members,
      p_request:entry.request,p_rate_key:hash("festival-registration:"+address),
    });
    if(error){
      const conflict=/^(email_already_registered|duplicate_roster_email|participant_email_required)_(\d+)$/.exec(error.message);
      if(conflict) return {message:`Participant${entry.members.length===1?"":` ${conflict[2]}`}: ${conflict[1]==="participant_email_required"?"enter a valid email address":"this email is already used for this segment."}`};
      const messages:Record<string,string>={
        submission_rate_limit_exceeded:"Too many submissions from this connection. Try again in an hour.",
        duplicate_member:"A matching participant is already registered in this segment. Check the member list.",
        email_already_registered:"An email in this roster is already registered for this segment.",
        participant_email_required:"Every participant needs a valid email address.",
        retry_changed:"An earlier version of this registration was saved. Contact the organizers before submitting again.",
        invalid_roster:"Check the team size, class and institution requirements.",
        registration_unavailable:"This segment is unavailable for registration.",
        invalid_eligibility:"The selected class or category is not eligible for this segment.",
        invalid_project_type:"Choose a project type available for this Project Display category.",
      };
      return {message:messages[error.message]??"Registration could not be confirmed. Please try again."};
    }
    if(!z.uuid().safeParse(data).success) throw new Error();
    const {data:numbers,error:numberError}=await client.rpc("festival_registration_roster_numbers",{p_id:data});
    const parsed=z.array(z.object({name:z.string(),number:z.string()})).safeParse(numbers);
    if(numberError || !parsed.success || !parsed.data.length) throw new Error();
    let confirmationRef:string|null=null;
    let deliveryMessage="We couldn’t send your code. Your registration is saved. Please try again.";
    try {
      if(wasExisting){
        confirmationRef=await ensureConfirmationReference(data);
        deliveryMessage="This registration was already saved. No new code was sent; use the resend option on the confirmation page if needed.";
      } else {
        const delivery=await sendInitialConfirmations(data,lookupHash(`confirmation-ip:${address}`));
        confirmationRef=delivery.leaderReference;
        deliveryMessage=delivery.accepted>0
          ? "Verification code sent. Check your inbox or spam folder and enter the six-digit code below."
          : "We couldn’t send your code. Your registration is saved. Please try again.";
      }
    } catch { /* The registration is already saved; email can be retried. */ }
    confirmationRef ??= await ensureConfirmationReference(data).catch(()=>null);
    return {reference:parsed.data[0].number,references:parsed.data,confirmationRef,deliveryMessage};
  } catch {return {message:"Registration could not be confirmed. Please retry with the same details."};}
}
