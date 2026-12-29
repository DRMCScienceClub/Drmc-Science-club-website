import "server-only";

import { randomInt } from "node:crypto";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { lookupHash, sendConfirmationCode } from "@/lib/registration-lookup";
import {sendAndRecordRegistrationEmail} from "@/lib/resend-registration-email-core";
import {localTestCodeHashInput,localTestCookieHashInput} from "@/lib/local-registration-test";

const memberSchema = z.object({ id: z.uuid(), email: z.email(), number: z.string() });
const issuedSchema=z.object({state:z.literal("ready"),challengeId:z.uuid(),codeExpiry:z.string(),participationDeadline:z.string()});
const contextSchema = z.object({
  festival:z.string(),segment:z.string(),number:z.string().nullable(),team:z.string(),
  status:z.string(),verification:z.string(),participationDeadline:z.string().nullable(),
  codeExpiry:z.string().nullable(),resendAfter:z.string().nullable(),
  memberCount:z.number(),isLeader:z.boolean(),deliveryAccepted:z.number(),deliveryFailed:z.number(),teamReady:z.boolean(),
});
export type ConfirmationContext = z.infer<typeof contextSchema>;

export function referenceForRegistration(id:string) { return lookupHash(`festival-confirmation-ref:${id}`); }
export function pendingReference(request:string,position:number) { return lookupHash(`pending-festival-ref:${request}:${position}`); }
export function referenceHash(reference:string) {
  return /^[a-f0-9]{64}$/.test(reference) ? lookupHash(`festival-confirmation-hash:${reference}`) : null;
}
export function localTestCookieValue(reference:string) { return lookupHash(localTestCookieHashInput(reference)); }

export async function issueLocalTestCode(reference:string,ipKey:string) {
  if(process.env.NODE_ENV!=="development") return "unavailable";
  const hash=referenceHash(reference);
  if(!hash) return "unavailable";
  const {data,error}=await createSupabaseAdminClient().rpc("issue_pending_festival_code",{
    p_ref_hash:hash,p_code_hash:lookupHash(localTestCodeHashInput(reference)),p_ip_key:ipKey,
  });
  return error?"failed":String(data?.state??"failed");
}

export async function ensureConfirmationReference(id:string) {
  const reference=referenceForRegistration(id);
  const {data,error}=await createSupabaseAdminClient().rpc("set_festival_confirmation_reference",{
    p_id:id,p_ref_hash:referenceHash(reference),
  });
  return error||!data?null:reference;
}

export async function confirmationContext(reference:string) {
  const hash=referenceHash(reference);
  if(!hash) return null;
  const pending=await createSupabaseAdminClient().rpc("pending_festival_context",{p_ref_hash:hash});
  if(!pending.error && pending.data) return contextSchema.safeParse(pending.data).data??null;
  const {data,error}=await createSupabaseAdminClient().rpc("festival_confirmation_context",{p_ref_hash:hash});
  if(error) return null;
  return contextSchema.safeParse(data).data??null;
}

const pendingMemberSchema=z.object({pendingId:z.uuid(),request:z.uuid(),position:z.number(),email:z.email()});
const pendingRosterSchema=z.array(z.object({position:z.number(),email:z.email(),refHash:z.string()}));

async function sendPendingMember(member:z.infer<typeof pendingMemberSchema>,ipKey:string) {
  const reference=pendingReference(member.request,member.position);
  const client=createSupabaseAdminClient();
  const code=String(randomInt(0,1_000_000)).padStart(6,"0");
  const {data,error}=await client.rpc("issue_pending_festival_code",{
    p_ref_hash:referenceHash(reference),p_code_hash:lookupHash(`festival-confirmation-code:${reference}:${code}`),p_ip_key:ipKey,
  });
  if(error || data?.state!=="ready") return {reference,state:data?.state??"failed"};
  const issued=issuedSchema.safeParse(data);
  const context=await confirmationContext(reference);
  if(!issued.success || !context) {
    if(data?.challengeId) await client.rpc("mark_pending_festival_delivery",{p_id:data.challengeId,p_sent:false});
    return {reference,state:"failed"};
  }
  const delivery=await sendAndRecordRegistrationEmail(
    ()=>sendConfirmationCode({email:member.email,code,festival:context.festival,segment:context.segment,
      number:null,team:context.team,codeExpiry:issued.data.codeExpiry,
      participationDeadline:issued.data.participationDeadline,reference}),
    async accepted=>{
      const marked=await client.rpc("mark_pending_festival_delivery",{p_id:issued.data.challengeId,p_sent:accepted});
      return !marked.error&&!!marked.data;
    },
  );
  if(delivery.category==="delivery_record_failed") console.error("[registration-email] delivery record failed",{category:delivery.category});
  return {reference,state:delivery.state==="accepted"?"accepted":"failed"};
}

export async function sendInitialPendingConfirmations(request:string,pendingId:string,ipKey:string) {
  const client=createSupabaseAdminClient();
  const {data,error}=await client.rpc("pending_festival_roster",{p_id:pendingId});
  const roster=pendingRosterSchema.safeParse(data);
  if(error||!roster.success) return {leaderReference:null,accepted:0,failed:1};
  const outcomes=[];
  for(const member of roster.data) {
    if(member.refHash!==referenceHash(pendingReference(request,member.position))) continue;
    outcomes.push(await sendPendingMember({pendingId,request,position:member.position,email:member.email},ipKey));
  }
  return {leaderReference:pendingReference(request,1),leaderAccepted:outcomes[0]?.state==="accepted",
    accepted:outcomes.filter(x=>x.state==="accepted").length,
    failed:outcomes.filter(x=>x.state==="failed").length};
}

async function resendPending(reference:string,ipKey:string,team:boolean) {
  const client=createSupabaseAdminClient(),hash=referenceHash(reference);
  if(!hash) return null;
  const {data,error}=await client.rpc("pending_festival_member",{p_ref_hash:hash});
  const member=pendingMemberSchema.safeParse(data);
  if(error||!member.success) return null;
  if(!team) {
    const outcome=await sendPendingMember(member.data,ipKey);
    return {state:outcome.state,accepted:outcome.state==="accepted"?1:0,failed:outcome.state==="failed"?1:0};
  }
  if(member.data.position!==1) return null;
  const roster=await client.rpc("pending_festival_roster_for_ref",{p_ref_hash:hash});
  const parsed=pendingRosterSchema.safeParse(roster.data);
  if(roster.error||!parsed.success) return null;
  const outcomes=[];
  for(const row of parsed.data) outcomes.push(await sendPendingMember({...member.data,position:row.position,email:row.email},ipKey));
  return {state:"done",accepted:outcomes.filter(x=>x.state==="accepted").length,
    failed:outcomes.filter(x=>x.state==="failed").length};
}

export async function verifyPendingConfirmation(reference:string,codeHash:string,tokenHash:string) {
  const hash=referenceHash(reference);
  if(!hash) return null;
  const {data,error}=await createSupabaseAdminClient().rpc("pending_festival_context",{p_ref_hash:hash});
  if(error||!data) return null;
  const result=await createSupabaseAdminClient().rpc("verify_pending_festival_code",{
    p_ref_hash:hash,p_code_hash:codeHash,p_token_hash:tokenHash,
  });
  return result.error?"unavailable":String(result.data);
}

async function sendForMember(member:z.infer<typeof memberSchema>,ipKey:string) {
  const reference=referenceForRegistration(member.id),hash=referenceHash(reference)!;
  const client=createSupabaseAdminClient();
  const {data:stored,error:storeError}=await client.rpc("set_festival_confirmation_reference",{p_id:member.id,p_ref_hash:hash});
  if(storeError||!stored) return {reference,state:"failed" as const};
  const code=String(randomInt(0,1_000_000)).padStart(6,"0");
  const {data:issued,error:issueError}=await client.rpc("issue_festival_confirmation",{
    p_ref_hash:hash,p_code_hash:lookupHash(`festival-confirmation-code:${reference}:${code}`),p_ip_key:ipKey,
  });
  if(issueError||!issued||issued.state!=="ready") return {reference,state:issued?.state==="cooldown"?"cooldown" as const:issued?.state==="limited"?"limited" as const:"failed" as const};
  const parsedIssue=issuedSchema.safeParse(issued);
  if(!parsedIssue.success) return {reference,state:"failed" as const};
  const context=await confirmationContext(reference);
  if(!context) {
    await client.rpc("mark_festival_confirmation_delivery",{p_id:parsedIssue.data.challengeId,p_sent:false});
    return {reference,state:"failed" as const};
  }
  const delivery=await sendAndRecordRegistrationEmail(
    ()=>sendConfirmationCode({email:member.email,code,festival:context.festival,segment:context.segment,
      number:member.number,team:context.team,codeExpiry:parsedIssue.data.codeExpiry,
      participationDeadline:parsedIssue.data.participationDeadline,reference}),
    async accepted=>{
      const {data:marked,error:markError}=await client.rpc("mark_festival_confirmation_delivery",{p_id:parsedIssue.data.challengeId,p_sent:accepted});
      return !markError&&!!marked;
    },
  );
  if(delivery.category==="delivery_record_failed") console.error("[registration-email] delivery record failed",{category:delivery.category});
  return {reference,state:delivery.state};
}

export async function sendInitialConfirmations(receipt:string,ipKey:string) {
  const {data,error}=await createSupabaseAdminClient().rpc("festival_confirmation_roster",{p_receipt:receipt});
  if(error) return {leaderReference:null,accepted:0,failed:1,total:0};
  const parsed=z.array(memberSchema).safeParse(data);
  if(!parsed.success||!parsed.data.length) return {leaderReference:null,accepted:0,failed:1,total:0};
  const outcomes=[];
  for(const member of parsed.data) outcomes.push(await sendForMember(member,ipKey));
  return {leaderReference:outcomes[0]?.reference??null,total:outcomes.length,
    accepted:outcomes.filter(item=>item.state==="accepted").length,
    failed:outcomes.filter(item=>item.state==="failed"||item.state==="uncertain").length};
}

export async function resendConfirmation(reference:string,ipKey:string,team:boolean) {
  const pending=await resendPending(reference,ipKey,team);
  if(pending) return pending;
  const hash=referenceHash(reference);
  if(!hash) return {state:"invalid" as const,accepted:0,failed:0};
  if(team) {
    const {data,error}=await createSupabaseAdminClient().rpc("festival_confirmation_roster_for_leader",{p_ref_hash:hash});
    const parsed=z.array(memberSchema).safeParse(data);
    if(error||!parsed.success||!parsed.data.length) return {state:"invalid" as const,accepted:0,failed:0};
    const outcomes=[];
    for(const member of parsed.data) outcomes.push(await sendForMember(member,ipKey));
    return {state:"done" as const,accepted:outcomes.filter(item=>item.state==="accepted").length,
      failed:outcomes.filter(item=>item.state==="failed"||item.state==="uncertain").length};
  }
  const {data,error}=await createSupabaseAdminClient().rpc("festival_confirmation_member",{p_ref_hash:hash});
  const parsed=memberSchema.safeParse(data);
  if(error||!parsed.success) return {state:"invalid" as const,accepted:0,failed:0};
  const outcome=await sendForMember(parsed.data,ipKey);
  return {state:outcome.state,accepted:outcome.state==="accepted"?1:0,failed:outcome.state==="failed"||outcome.state==="uncertain"?1:0};
}
