import "server-only";

import { randomInt } from "node:crypto";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { lookupHash, sendConfirmationCode } from "@/lib/registration-lookup";

const memberSchema = z.object({ id: z.uuid(), email: z.email(), number: z.string() });
const issuedSchema=z.object({state:z.literal("ready"),challengeId:z.uuid(),codeExpiry:z.string(),participationDeadline:z.string()});
const contextSchema = z.object({
  festival:z.string(),segment:z.string(),number:z.string(),team:z.string(),
  status:z.string(),verification:z.string(),participationDeadline:z.string().nullable(),
  codeExpiry:z.string().nullable(),resendAfter:z.string().nullable(),
  memberCount:z.number(),isLeader:z.boolean(),deliveryAccepted:z.number(),deliveryFailed:z.number(),teamReady:z.boolean(),
});
export type ConfirmationContext = z.infer<typeof contextSchema>;

export function referenceForRegistration(id:string) { return lookupHash(`festival-confirmation-ref:${id}`); }
export function referenceHash(reference:string) {
  return /^[a-f0-9]{64}$/.test(reference) ? lookupHash(`festival-confirmation-hash:${reference}`) : null;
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
  const {data,error}=await createSupabaseAdminClient().rpc("festival_confirmation_context",{p_ref_hash:hash});
  if(error) return null;
  return contextSchema.safeParse(data).data??null;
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
  try {
    await sendConfirmationCode({email:member.email,code,festival:context.festival,segment:context.segment,
      number:member.number,team:context.team,codeExpiry:parsedIssue.data.codeExpiry,
      participationDeadline:parsedIssue.data.participationDeadline,reference});
    const {data:marked,error:markError}=await client.rpc("mark_festival_confirmation_delivery",{p_id:parsedIssue.data.challengeId,p_sent:true});
    return {reference,state:markError||!marked?"uncertain" as const:"accepted" as const};
  } catch {
    await client.rpc("mark_festival_confirmation_delivery",{p_id:parsedIssue.data.challengeId,p_sent:false});
    return {reference,state:"failed" as const};
  }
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
