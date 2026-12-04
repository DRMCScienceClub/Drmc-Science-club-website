"use server";

import {z} from "zod";
import {revalidatePath} from "next/cache";
import {requireRole} from "@/lib/auth";
import {createSupabaseServerClient} from "@/lib/supabase/server";

export async function deleteParticipant(id:unknown) {
  await requireRole(["super_admin"],"/admin/participants");
  const parsed=z.uuid().safeParse(id);
  if(!parsed.success) return {removed:false,message:"Invalid participant ID."};
  const client=await createSupabaseServerClient();
  const {data,error}=await client.rpc("delete_festival_participant",{p_id:parsed.data});
  if(error) return {removed:false,message:"Could not delete this participant. Please retry."};
  if(!data) return {removed:false,message:"This participant has already been removed. Refresh the list."};
  revalidatePath("/admin/participants");
  revalidatePath("/admin/participants/operations");
  return {removed:true,message:"Participant deleted. The action was recorded in the audit log."};
}
