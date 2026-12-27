"use server";
import {z} from "zod";
import {revalidatePath} from "next/cache";
import {requireRole} from "@/lib/auth";
import {createSupabaseServerClient} from "@/lib/supabase/server";
import {testRegistrationSchema,validateTestRoster} from "@/lib/test-registration";
import {normalizeContactPhone} from "@/lib/registration-phone";

export async function createTestRegistration(input:unknown){
  await requireRole(["editor","super_admin"],"/admin/participants/test-registration");
  const parsed=testRegistrationSchema.safeParse(input);
  if(!parsed.success)return {message:"Check "+parsed.error.issues[0].path.join(" · ")+": "+parsed.error.issues[0].message};
  const entry=parsed.data, db=await createSupabaseServerClient();
  const {data:festival,error:readError}=await db.from("festivals").select("data").eq("id",entry.festival).maybeSingle();
  if(readError||!festival)return {message:"Festival rules could not be loaded. Please retry."};
  const settings=(festival.data as {segments?:Array<Record<string,unknown>>})?.segments?.find(s=>s.slug===entry.segment);
  const validation=settings?validateTestRoster(settings,entry):"Select a saved segment in this festival.";
  if(validation)return {message:validation};
  const {data,error}=await db.rpc("create_admin_test_registration",{p_request:entry.request,p_festival:entry.festival,p_segment:entry.segment,p_team:entry.team,p_project_type:entry.projectType,p_members:entry.members.map(m=>({...m,phone:normalizeContactPhone(m.phone)}))});
  if(error){console.error("[admin.test.create]",{code:error.code,operation:"create_admin_test_registration"});return {message:error.code==="PGRST202"?"Apply the admin test participation migration before using this feature.":"Test registration could not be saved. Check the saved segment rules and retry with the same details."};}
  revalidatePath("/admin/participants");
  return {message:"TEST registration created. No email was sent.",created:true,receipt:data as string};
}
export async function deleteTestRegistration(input:unknown){
  await requireRole(["editor","super_admin"],"/admin/participants");
  const id=z.uuid().safeParse(input);
  if(!id.success)return {removed:false,message:"Invalid test registration ID."};
  const db=await createSupabaseServerClient();
  const {data,error}=await db.rpc("delete_admin_test_registration",{p_id:id.data});
  if(error){console.error("[admin.test.delete]",{code:error.code,operation:"delete_admin_test_registration"});return {removed:false,message:"Test cleanup failed. No real registration was removed. Check the migration and retry."};}
  revalidatePath("/admin/participants");revalidatePath("/admin/participants/operations");
  return {removed:!!data,message:data?"TEST registration and its test team removed. Cleanup recorded in the audit log.":"Test registration not found. Refresh the list."};
}
