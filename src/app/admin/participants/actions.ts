"use server";

import {z} from "zod";
import {bulkParticipantDeletionSchema} from "@/lib/participant-deletion";
import {revalidatePath} from "next/cache";
import {requireRole} from "@/lib/auth";
import {createSupabaseServerClient} from "@/lib/supabase/server";

function safeDatabaseDiagnostic(value: string | null | undefined) {
  return (value ?? "")
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/gi, "[redacted-id]")
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[redacted-email]")
    .replace(/\+?\d[\d\s().-]{7,}\d/g, "[redacted-phone]")
    .slice(0, 600);
}

export async function deleteParticipant(id:unknown) {
  await requireRole(["super_admin"],"/admin/participants");
  const parsed=z.uuid().safeParse(id);
  if(!parsed.success) return {removed:false,message:"Invalid participant ID."};
  const client=await createSupabaseServerClient();
  const {data,error}=await client.rpc("delete_festival_participant",{p_id:parsed.data});
  if(error) {
    const constraint = `${error.message} ${error.details ?? ""}`.match(/([a-z][a-z0-9_]*_fkey)\b/i)?.[1] ?? null;
    console.error("[admin.participants.delete] Database deletion failed", {
      code: error.code,
      constraint,
      message: safeDatabaseDiagnostic(error.message),
      details: safeDatabaseDiagnostic(error.details),
      hint: safeDatabaseDiagnostic(error.hint),
    });
    if(error.code === "23503" && constraint === "pending_festival_registrations_finalized_id_fkey") {
      return {removed:false,message:"A linked pending verification record is blocking deletion. Apply the participant deletion migration, then retry."};
    }
    return {removed:false,message:"Could not delete this participant. The failure was recorded in server diagnostics; please retry or contact a super admin."};
  }
  if(!data) return {removed:false,message:"This participant has already been removed. Refresh the list."};
  revalidatePath("/admin/participants");
  revalidatePath("/admin/participants/operations");
  return {removed:true,message:"Participant deleted. The action was recorded in the audit log."};
}

export async function deleteParticipants(input:unknown){
  const identity=await requireRole(["editor","super_admin"],"/admin/participants");
  const parsed=bulkParticipantDeletionSchema.safeParse(input);
  if(!parsed.success)return {removed:false,message:"Confirm a selection of 1–500 registrations (up to 1,000 affected participant entries)."};
  const client=await createSupabaseServerClient();
  // The database checks the actual saved flags again. Client-supplied flags
  // never determine who may delete a real registration.
  const {data,error}=await client.rpc("delete_festival_participants_bulk",{p_ids:parsed.data.ids,p_expected_ids:parsed.data.expectedIds});
  if(error){
    console.error("[admin.participants.bulk-delete]",{code:error.code,operation:"delete_festival_participants_bulk",role:identity.role});
    const messages:Record<string,string>={participant_selection_changed:"The selection or team membership changed. Refresh and review the selection before deleting.",test_has_result_reference:"A TEST record has an unexpected result link. Nothing was deleted; ask a superadmin to review it.",mixed_test_team:"A test team contains real data. Nothing was deleted; ask a superadmin to review it."};
    return {removed:false,message:error.code==="42501"?"Only superadmins can delete real registrations. Select TEST registrations only.":error.code==="PGRST202"?"Apply the bulk participant deletion migration (202612270004), then retry.":messages[error.message]??"Bulk deletion failed. Nothing was deleted. Refresh and retry."};
  }
  const result=z.object({deletedIds:z.array(z.uuid()),realCount:z.number().int(),testCount:z.number().int()}).safeParse(data);
  if(!result.success)return {removed:false,message:"Could not confirm the deletion result. Refresh the list before retrying."};
  revalidatePath("/admin/participants");revalidatePath("/admin/participants/operations");
  return {removed:true,deletedIds:result.data.deletedIds,message:`Deleted ${result.data.deletedIds.length} participant entries (${result.data.testCount} TEST, ${result.data.realCount} real). Recorded in the audit log.`};
}
