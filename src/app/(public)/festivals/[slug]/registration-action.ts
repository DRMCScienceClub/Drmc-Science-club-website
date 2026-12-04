"use server";

import {createHmac} from "node:crypto";
import {headers} from "next/headers";
import {z} from "zod";
import {createSupabaseAdminClient} from "@/lib/supabase/admin";
import {registrationClasses,registrationCategories} from "@/lib/segment-registration";

const member = z.object({
  name:z.string().trim().min(2).max(120), institution:z.string().trim().min(2).max(180),
  grade:z.enum(registrationClasses),category:z.union([z.literal(""),z.enum(registrationCategories)]), email:z.union([z.literal(""),z.email().max(254)]),
});
const submission=z.object({festival:z.string().min(1).max(200),segment:z.string().min(1).max(200),
  team:z.string().trim().max(100),request:z.uuid(),members:z.array(member).min(1).max(100),
  confirmed:z.literal(true),website:z.string().max(500).default("")});

export async function registerParticipant(input:unknown) {
  const result=submission.safeParse(input);
  if(!result.success) {
    const issue=result.error.issues[0];
    const prefix=issue.path[0]==="members" && typeof issue.path[1]==="number" ? "Participant "+(issue.path[1]+1)+": " : "";
    return {message:prefix+"Check "+String(issue.path.at(-1))+". "+issue.message};
  }
  const entry=result.data;
  if(entry.website.trim()) return {message:"Registration could not be confirmed."};
  const duplicateKeys=entry.members.map(m=>JSON.stringify([m.name.trim().normalize("NFKC").replace(/\s+/g," ").toLowerCase(),m.institution.trim().normalize("NFKC").replace(/\s+/g," ").toLowerCase(),m.grade]));
  if(new Set(duplicateKeys).size!==duplicateKeys.length) return {message:"The same participant appears more than once in this team."};
  try {
    const secret=process.env.SUPABASE_SERVICE_ROLE_KEY;
    if(!secret) throw new Error();
    const hash=(text:string)=>createHmac("sha256",secret).update(text).digest("hex");
    const requestHeaders=await headers();
    const address=requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() || requestHeaders.get("x-real-ip") || "unknown";
    const members=entry.members.map(m=>{
      const email=m.email.toLowerCase();
      const name=m.name.normalize("NFKC").replace(/\s+/g," ").toLowerCase();
      const identity=email?[entry.festival,entry.segment,email,name]:["email-free",entry.festival,entry.segment,name,m.institution.normalize("NFKC").replace(/\s+/g," ").toLowerCase(),m.grade];
      return {...m,email,identity:hash(JSON.stringify(identity)),person:email?hash(JSON.stringify(["participant",email,name])):null};
    });
    const client=createSupabaseAdminClient();
    const {data,error}=await client.rpc("register_festival_roster",{
      p_festival:entry.festival,p_segment:entry.segment,p_team:entry.team,p_members:members,
      p_request:entry.request,p_rate_key:hash("festival-registration:"+address),
    });
    if(error){
      const messages:Record<string,string>={
        submission_rate_limit_exceeded:"Too many submissions from this connection. Try again in an hour.",
        duplicate_member:"A matching participant is already registered in this segment. Check the member list.",
        retry_changed:"An earlier version of this registration was saved. Contact the organizers before submitting again.",
        invalid_roster:"Check the team size, class and institution requirements.",
        registration_unavailable:"This segment is unavailable for registration.",
        invalid_eligibility:"The selected class or category is not eligible for this segment.",
      };
      return {message:messages[error.message]??"Registration could not be confirmed. Please try again."};
    }
    if(!z.uuid().safeParse(data).success) throw new Error();
    const {data:numbers,error:numberError}=await client.rpc("festival_registration_roster_numbers",{p_id:data});
    const parsed=z.array(z.object({name:z.string(),number:z.string()})).safeParse(numbers);
    if(numberError || !parsed.success || !parsed.data.length) throw new Error();
    return {reference:parsed.data[0].number,references:parsed.data};
  } catch {return {message:"Registration could not be confirmed. Please retry with the same details."};}
}
