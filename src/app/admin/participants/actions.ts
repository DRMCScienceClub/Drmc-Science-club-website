"use server";

import {z} from "zod";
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
