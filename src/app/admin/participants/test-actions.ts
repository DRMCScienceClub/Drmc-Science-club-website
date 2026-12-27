"use server";
import {z} from "zod";
import {revalidatePath} from "next/cache";
import {requireRole} from "@/lib/auth";
import {createSupabaseServerClient} from "@/lib/supabase/server";
import {testRegistrationSchema,validateTestRoster,duplicateTestRegistrationSchema} from "@/lib/test-registration";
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
  const receipt=z.uuid().safeParse(data);
  if(!receipt.success)return {message:"Could not confirm the saved TEST registration. Retry the same details before creating another."};
  const {data:saved,error:verifyError}=await db.from("festival_registrations").select("id,registration_number").eq("id",receipt.data).eq("is_test",true).maybeSingle();
  if(verifyError||!saved){console.error("[admin.test.readback]",{code:verifyError?.code??"missing_test_record"});return {message:"The save could not be confirmed in the participant list. Retry the same details or check the migration and permissions."};}
  revalidatePath("/admin/participants");
  return {message:`TEST registration ${saved.registration_number} created. No email was sent.`,created:true,receipt:saved.id};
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

export async function duplicateTestRegistration(input:unknown){
  await requireRole(["editor","super_admin"],"/admin/participants");
  const parsed=duplicateTestRegistrationSchema.safeParse(input);
  if(!parsed.success)return {created:false,message:"Choose a TEST registration and 1–100 additional copies."};
  const db=await createSupabaseServerClient();
  const {data,error}=await db.rpc("duplicate_admin_test_registration",{p_id:parsed.data.id,p_copies:parsed.data.copies,p_request:parsed.data.request});
  if(error){
    console.error("[admin.test.duplicate]",{code:error.code,operation:"duplicate_admin_test_registration"});
    const messages:Record<string,string>={not_test_registration:"Only TEST registrations can be duplicated.",test_template_unavailable:"The original TEST registration is unavailable. Refresh the list.",test_batch_too_large:"This batch exceeds 1,000 participant rows. Choose fewer copies.",retry_changed:"The original TEST details changed. Check the list before starting a new batch."};
    return {created:false,message:error.code==="PGRST202"?"Apply the test duplication migration (202612270003) before duplicating tests.":messages[error.message]??"The TEST batch could not be created. Nothing was partially saved. Retry the same batch."};
  }
  const result=z.object({copies:z.number().int(),participants:z.number().int(),ids:z.array(z.uuid())}).safeParse(data);
  if(!result.success)return {created:false,message:"Could not confirm the batch result. Retry this same batch before creating another."};
  revalidatePath("/admin/participants");
  return {created:true,message:`${result.data.copies} additional TEST registrations created (${result.data.participants} participant entries). No emails sent.`,...result.data};
}
