import { z } from "zod";
import { normalizeContactPhone } from "@/lib/registration-phone";
import type {FestivalResult} from "@/types/content";

export const caRewardSchema = z.object({
  name:z.string().trim().min(2).max(120),
  description:z.string().trim().max(500).default(""),
  availability:z.string().trim().max(100).default(""),
  eligibility:z.string().trim().max(500).default(""),
  active:z.boolean().default(true),
});
export const caSettingsSchema = z.object({
  published:z.boolean().default(false),
  open:z.boolean().default(false),
  heading:z.string().trim().min(2).max(100).default("Campus Ambassador"),
  rewards:z.array(caRewardSchema).max(30).default([]),
});
export type CaSettings=z.infer<typeof caSettingsSchema>;
export const defaultCaSettings:CaSettings={published:false,open:false,heading:"Campus Ambassador",rewards:[]};
export function festivalCaSettings(value:unknown):CaSettings {
  const parsed=caSettingsSchema.safeParse(value);
  return parsed.success?parsed.data:defaultCaSettings;
}

export const caApplicationSchema=z.object({
  name:z.string().trim().min(2).max(120),
  email:z.string().trim().email().max(254).transform(value=>value.toLowerCase()),
  phone:z.string().trim().refine(value=>!!normalizeContactPhone(value),"Enter a valid Bangladesh mobile number."),
  institution:z.string().trim().min(2).max(180),
  facebookUrl:z.url().refine(value=>{
    try {
      const url=new URL(value);
      return url.protocol==="https:" && (url.hostname==="facebook.com" || url.hostname==="www.facebook.com" || url.hostname==="m.facebook.com");
    } catch { return false; }
  },"Use an HTTPS facebook.com link."),
  previousAmbassador:z.enum(["yes","no"]),
  willingToPromote:z.enum(["yes","no"]),
  motivation:z.string().trim().min(15).max(3000),
});

// New references are short numeric codes; older hexadecimal references remain valid.
export const caReferencePattern=/^CA-(?:[0-9]{8}|[A-F0-9]{12})$/;
export const caReferenceSchema=z.string().trim().toUpperCase().regex(caReferencePattern);
export const caReviewSchema=z.object({id:z.uuid(),status:z.enum(["pending","in_review","approved","rejected"]),note:z.string().trim().max(1000)});
export const caAwardAssignmentSchema=z.object({id:z.uuid(),award:z.string().trim().max(120).refine(value=>value.length===0||value.length>=2),published:z.boolean()});
export function publishedCaAwardResults(rows:Array<{award:string;recipient:string;institution:string;status:string}>):FestivalResult[] {
  return rows.filter(row=>row.status==="published").map(row=>({
    segment:"Campus Ambassador",position:row.award,recipient:row.recipient,
    institution:row.institution,category:"Campus Ambassador",resultType:"individual",status:"published",
  }));
}
export function canManageCampusAmbassadors(role:string|null|undefined) {
  return role==="editor" || role==="executive_admin" || role==="super_admin";
}
export function validCaReferral(application:{festival_id:string;status:string;email_verified_at:string|null}|null|undefined,festivalId:string) {
  return !!application && application.festival_id===festivalId && application.status==="approved" && !!application.email_verified_at;
}
export function pendingMemberCaReferral(applicationId:string|null,memberIndex:number) {
  return memberIndex===0 ? applicationId : null;
}
export function caReferralCounts(rows:Iterable<{ca_application_id:string|null;participant_key:string|null;id:string;status:string;is_test:boolean}>) {
  const people=new Map<string,Set<string>>();
  for(const row of rows) {
    if(!row.ca_application_id||row.status!=="registered"||row.is_test)continue;
    if(!people.has(row.ca_application_id))people.set(row.ca_application_id,new Set());
    people.get(row.ca_application_id)!.add(row.participant_key||row.id);
  }
  return new Map(Array.from(people,([id,participants])=>[id,participants.size]));
}
export const CA_PHOTO_LIMIT=1024*1024;
export function validCaPhotoInput(photo:{size:number;type:string}|null|undefined) {
  return !!photo && photo.size>0 && photo.size<=CA_PHOTO_LIMIT &&
    ["image/jpeg","image/png","image/webp","image/avif"].includes(photo.type);
}
