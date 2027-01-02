"use server";

import {requireRole} from "@/lib/auth";
import {spotRules,type SpotSegment} from "@/lib/spot-registration";
import {createHmac} from "node:crypto";
import {cookies,headers} from "next/headers";
import {z} from "zod";
import {createSupabaseAdminClient} from "@/lib/supabase/admin";
import {createSupabaseServerClient} from "@/lib/supabase/server";
import type {RegistrationCardData} from "@/components/features/registration-card";
import {registrationClasses,registrationCategories,categoryForClass,validateRegistrationSelection} from "@/lib/segment-registration";
import {normalizeContactPhone} from "@/lib/registration-phone";
import {issueLocalTestCode,localTestCookieValue,pendingReference,referenceHash,sendInitialPendingConfirmations} from "@/lib/registration-confirmation";
import {lookupHash} from "@/lib/registration-lookup";
import {isLocalDevelopmentRequest,isLocalTestContact,LOCAL_TEST_COOKIE} from "@/lib/local-registration-test";
import {validateOlympiadSelection,type OlympiadChoice} from "@/lib/olympiad-registration";
import {caReferenceSchema,pendingMemberCaReferral,validCaReferral} from "@/lib/campus-ambassador";
import {isPaidRegistrationFee,normalizeBkashTransactionId} from "@/lib/bkash-transaction";

const member = z.object({
  name:z.string().trim().min(2).max(120), institution:z.string().trim().min(2).max(180),
  grade:z.enum(registrationClasses),category:z.union([z.literal(""),z.enum(registrationCategories)]), email:z.string().trim().email().max(254).transform(value=>value.toLowerCase()),
  phone:z.string().trim().max(24),
});
const receiptSchema=z.object({
   segment:z.string(),team:z.string(),fee:z.number().int().min(0),payment:z.enum(["paid","free"]),
   members:z.array(z.object({name:z.string(),number:z.string().min(1),category:z.string()})).min(1),
 });
const submission=z.object({paymentReceived:z.boolean().default(false),bkashTransactionId:z.string().max(64).default(""),spotFee:z.number().int().min(0).optional(),festival:z.string().min(1).max(200),segment:z.string().min(1).max(200),
  team:z.string().trim().max(100),projectType:z.string().max(40).default(""),request:z.uuid(),members:z.array(member).min(1).max(100),
  olympiads:z.array(z.string().trim().min(1).max(120)).max(20).default([]),
  caReference:z.string().trim().max(20).default(""),
  confirmed:z.literal(true),website:z.string().max(500).default("")});

export async function checkCaReference(festivalSlug:string,rawReference:string) {
  if(!/^[a-z0-9-]{1,200}$/.test(festivalSlug))return false;
  const code=caReferenceSchema.safeParse(rawReference);
  if(!code.success)return false;
  const client=createSupabaseAdminClient();
  const {data:festival,error:festivalError}=await client.from("festivals").select("id").eq("slug",festivalSlug).eq("status","published").maybeSingle();
  if(festivalError||!festival)return false;
  const {data,error}=await client.from("campus_ambassador_applications").select("id,festival_id,status,email_verified_at").eq("reference_code",code.data).maybeSingle();
  return !error&&validCaReferral(data,festival.id);
}

export async function registerParticipant(input:unknown) {
  const result=submission.safeParse(input);
  if(!result.success) {
    const issue=result.error.issues[0];
    const singleParticipant=Array.isArray(input) ? false : typeof input==="object" && input!==null && "members" in input && Array.isArray(input.members) && input.members.length===1;
    const prefix=issue.path[0]==="members" && typeof issue.path[1]==="number" ? `Participant${singleParticipant?"":` ${issue.path[1]+1}`}: ` : "";
    return {message:prefix+"Check "+String(issue.path.at(-1))+". "+issue.message};
  }
  const entry=result.data;
  const volunteer = entry.spotFee!==undefined
    ? await requireRole(["editor","super_admin"],"/admin/participants/spot")
    : null;
  const client=createSupabaseAdminClient();
  const {data:festivalRow,error:festivalError}=await client.from("festivals").select("id,title,venue,data,status").eq("slug",entry.festival).maybeSingle();
  if(festivalError || !festivalRow) return {message:"Registration is temporarily unavailable. Please try again later."};
  const festivalData=festivalRow.data as {segments?:Array<Record<string,unknown>>};
  const settings=festivalData?.segments?.find(segment=>segment.slug===entry.segment);
  if(!settings) return {message:"Registration is unavailable for this segment."};
  const paidOnlineSegment=entry.spotFee===undefined && isPaidRegistrationFee(typeof settings.fee==="string"?settings.fee:undefined);
  const bkashTransactionId=entry.bkashTransactionId.trim()?normalizeBkashTransactionId(entry.bkashTransactionId):null;
  if(paidOnlineSegment && !bkashTransactionId)
    return {message:"Enter a valid bKash Send Money transaction ID (6–32 letters or numbers)."};
  if(!paidOnlineSegment && entry.bkashTransactionId.trim())
    return {message:"A bKash transaction ID is only needed for a paid online segment."};
  if(entry.spotFee!==undefined){
    const rules=spotRules(settings as SpotSegment);
    if(!rules || festivalRow.status!=="published" || festivalRow.data.status==="completed" || rules.fee!==entry.spotFee)
      return {message:"Spot registration is closed or has changed. Reload the form."};
    if((rules.fee>0)!==entry.paymentReceived)return {message:"Confirm receipt of the registration fee before submitting."};
    const leader=entry.members[0];
    if(entry.members.length<rules.min || entry.members.length>rules.max || rules.team!==!!entry.team ||
      entry.members.some(m=>(rules.sameInstitution && m.institution.toLowerCase()!==leader.institution.toLowerCase()) ||
      (!rules.allowMixedClasses && (m.grade!==leader.grade || m.category!==leader.category))))
      return {message:"Check team size, name, institution and class requirements."};
  }
  let caApplicationId:string|null=null;
  if(entry.caReference){
    const code=caReferenceSchema.safeParse(entry.caReference);
    if(!code.success)return {message:"Enter a valid Campus Ambassador reference or leave it blank."};
    const {data:ca,error:caError}=await client.from("campus_ambassador_applications").select("id,festival_id,status,email_verified_at")
      .eq("reference_code",code.data).maybeSingle();
    if(caError||!validCaReferral(ca,festivalRow.id))return {message:"This Campus Ambassador reference is not verified for this festival. Check it or leave the field blank."};
    caApplicationId=ca!.id;
  }
  const isOlympiads=settings.olympiadSection===true;
  if(isOlympiads&&settings.olympiadPublished!==true)return {message:"Olympiad registration is not available."};
  let selectedOlympiads:string[]=[];
  if(isOlympiads){
    const config=Array.isArray(settings.olympiadEvents)?settings.olympiadEvents as OlympiadChoice[]:[];
    const participantGroup=categoryForClass(entry.members[0]?.grade??"")??"";
    const selectionError=validateOlympiadSelection(config,entry.olympiads,participantGroup);
    if(selectionError)return {message:selectionError};
    selectedOlympiads=entry.olympiads;
  } else if(entry.olympiads.length) return {message:"Olympiad selections are only available in the Olympiads segment."};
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
    const localTest=isLocalDevelopmentRequest(process.env.NODE_ENV,requestHeaders.get("host")) &&
      isLocalTestContact(entry.members,entry.team);
    const members=entry.members.map((m,index)=>{
      const email=m.email;
      const name=m.name.normalize("NFKC").replace(/\s+/g," ").toLowerCase();
      const identity=[entry.festival,entry.segment,email,entry.request];
      return {...m,projectType:entry.projectType,selectedOlympiads,caApplicationId:pendingMemberCaReferral(caApplicationId,index),bkashTransactionId:index===0?bkashTransactionId:null,phone:phones[index],email,identity:hash(JSON.stringify(identity)),person:hash(JSON.stringify(["participant",email,name]))};
    });
    if(volunteer){
      const {data,error}=await client.rpc("register_spot_roster",{
        p_actor:volunteer.id,p_festival:festivalRow.id,p_segment:entry.segment,p_request:entry.request,
        p_team:entry.team,p_members:members,p_rules:settings,p_paid:entry.paymentReceived
      });
      const receipt=receiptSchema.safeParse(data);
      if(!error&&receipt.success){
        // The transaction has already confirmed the registration. A card read
        // failure must never turn that success into a prompt to submit again.
        let cards:RegistrationCardData[]=[];
        try {
          const authenticated=await createSupabaseServerClient();
          const {data:rows,error:cardError}=await authenticated.from("festival_registrations")
            .select("registration_number,participant_name,institution,grade,category,status,selected_olympiads")
            .in("registration_number",receipt.data.members.map(member=>member.number))
            .eq("festival_id",festivalRow.id).eq("segment_slug",entry.segment).eq("source","on_spot");
          if(cardError)throw cardError;
          const byNumber=new Map((rows??[]).map(row=>[row.registration_number,row]));
          if(receipt.data.members.every(member=>byNumber.has(member.number))){
            const roster=receipt.data.members.map(member=>byNumber.get(member.number)!);
            cards=roster.map(person=>({
              festival:festivalRow.title,segment:String(settings.title??entry.segment),number:person.registration_number,
              team:receipt.data.team,status:roster.some(member=>member.status==="cancelled")?"Cancelled":"Confirmed",
              venue:festivalRow.venue??"",
              selectedOlympiads:Array.isArray(person.selected_olympiads)?person.selected_olympiads:[],
              members:[person,...roster.filter(member=>member.registration_number!==person.registration_number)]
                .map(member=>({name:member.participant_name,institution:member.institution,grade:member.grade,
                  category:member.category,number:member.registration_number,
                  isLeader:member.registration_number===roster[0].registration_number})),
            }));
          }
        }catch(cause){
          console.error("Confirmed spot registration card preview unavailable",{code:typeof cause==="object"&&cause!==null&&"code" in cause?String(cause.code):"read_failed"});
        }
        return {receipt:receipt.data,cards};
      }
      if(error?.code==="PGRST202") {
        console.error("Spot registration function unavailable",{code:error.code});
        return {message:"Spot registration is unavailable in the configured database. Ask an administrator to check the database function and deployment settings. Do not collect the fee again."};
      }
      const messages:Record<string,string>={
        duplicate_member:"A participant already has an entry for this segment. Check the participant list before collecting another fee.",
        registration_unavailable:"Spot registration is closed or has changed. Reload the form.",
        retry_changed:"This request has already been used. Check the participant list before starting again.",
        invalid_ca:"Check the Campus Ambassador reference and try again.",
        rate_limit:"Too many requests. Please wait a minute and try again.",
        invalid_roster:"Check the participant details and team requirements, then try again.",
        payment_acknowledgment_required:"Confirm receipt of the registration fee before submitting.",
      };
      if(!messages[error?.message??data?.error]) console.error("Spot registration failed",{code:error?.code??"invalid_receipt"});
      return {message:messages[error?.message??data?.error]??"Could not confirm registration. Retry with the same details."};
    }
    const refs=members.map((_,index)=>referenceHash(pendingReference(entry.request,index+1)));
    const {data,error}=await client.rpc("create_pending_festival_registration",{
      p_request:entry.request,p_payload_hash:hash(JSON.stringify([entry.festival,entry.segment,entry.team,members])),
      p_festival:entry.festival,p_segment:entry.segment,p_team:entry.team,p_members:members,
      p_rate_key:hash("festival-registration:"+address),p_refs:refs,
    });
    if(error){
      const messages:Record<string,string>={
        submission_rate_limit_exceeded:"Too many submissions from this connection. Try again in an hour.",
        retry_changed:"These details changed after your earlier attempt. Reload the form and submit again.",
        invalid_roster:"Check the team size, class and institution requirements.",
        registration_unavailable:"This segment is unavailable for registration.",
      };
      return {message:messages[error.message]??"Registration could not be saved temporarily. Please try again."};
    }
    const pending=z.object({id:z.uuid(),existing:z.boolean()}).safeParse(data);
    if(!pending.success) throw new Error();
    const confirmationRef=pendingReference(entry.request,1);
    let deliveryMessage="We couldn’t send your code. Your details are saved temporarily. Please try again.";
    try {
      if(localTest){
        const state=await issueLocalTestCode(confirmationRef,lookupHash(`confirmation-ip:${address}`));
        if(state==="ready") {
          (await cookies()).set(LOCAL_TEST_COOKIE,localTestCookieValue(confirmationRef),{
            httpOnly:true,secure:false,sameSite:"strict",path:"/festival-registration",maxAge:24*60*60,
          });
          deliveryMessage="Local test code ready: enter 000000. No email was sent.";
        } else if(state==="cooldown") {
          deliveryMessage="Please wait before requesting another local test code.";
        } else if(state==="limited") {
          deliveryMessage="Too many test code requests. Please try again later.";
        }
      } else if(pending.data.existing){
        deliveryMessage="Your pending request is still available. Use the resend option if you need another code.";
      } else {
        const delivery=await sendInitialPendingConfirmations(entry.request,pending.data.id,lookupHash(`confirmation-ip:${address}`));
        deliveryMessage=delivery.leaderAccepted
          ? "Verification code sent. Check your inbox or spam folder and enter the six-digit code below."
          : "We couldn’t send your code. Your details are saved temporarily. Please try again.";
      }
    } catch { /* Pending details remain available for a resend. */ }
    return {confirmationRef,deliveryMessage};
  } catch {return {message:"Registration could not be saved temporarily. Please retry with the same details."};}
}
