"use server";

import {revalidatePath,revalidateTag} from "next/cache";
import {redirect} from "next/navigation";
import {requireRole} from "@/lib/auth";
import {createSupabaseServerClient} from "@/lib/supabase/server";
import {createSupabaseAdminClient} from "@/lib/supabase/admin";
import {caAwardAssignmentSchema,caReviewSchema} from "@/lib/campus-ambassador";
import {z} from "zod";

export type ReviewState={ok:boolean;message:string};
export async function reviewCaAction(_previous:ReviewState,formData:FormData):Promise<ReviewState> {
  await requireRole(["editor","executive_admin","super_admin"],"/admin/participants/campus-ambassadors");
  const input=caReviewSchema.safeParse({
    id:formData.get("id"),status:formData.get("status"),note:formData.get("note"),
  });
  if(!input.success)return {ok:false,message:"Check the review details."};
  const client=await createSupabaseServerClient();
  if(input.data.status==="approved"){
    const {data:application,error:lookupError}=await createSupabaseAdminClient().from("campus_ambassador_applications")
      .select("email_verified_at").eq("id",input.data.id).maybeSingle();
    if(lookupError||!application?.email_verified_at)return {ok:false,message:"The applicant must verify their email before approval."};
  }
  const {data,error}=await client.rpc("review_campus_ambassador",{
    p_id:input.data.id,p_status:input.data.status,p_note:input.data.note,
  });
  if(error||!data)return {ok:false,message:"The review could not be saved. Please retry."};
  revalidateTag("content:festivals",{expire:0});
  revalidatePath("/admin/participants/campus-ambassadors");
  revalidatePath(`/admin/participants/campus-ambassadors/${input.data.id}`);
  return {ok:true,message:"Review saved."};
}

export async function saveCaAwardAction(_previous:ReviewState,formData:FormData):Promise<ReviewState> {
  await requireRole(["editor","executive_admin","super_admin"],"/admin/participants/campus-ambassadors");
  const input=caAwardAssignmentSchema.safeParse({
    id:formData.get("id"),award:formData.get("award"),published:formData.get("published")==="on",
  });
  if(!input.success)return {ok:false,message:"Enter an award name of 2–120 characters, or clear it to remove the award."};
  const client=await createSupabaseServerClient();
  const {data,error}=await client.rpc("save_campus_ambassador_award",{
    p_application:input.data.id,p_award:input.data.award,p_publish:input.data.published,
  });
  if(error||!data)return {ok:false,message:"The award could not be saved. Publish only after approving the application."};
  revalidateTag("content:festivals",{expire:0});
  revalidatePath("/admin/participants/campus-ambassadors");
  revalidatePath(`/admin/participants/campus-ambassadors/${input.data.id}`);
  return {ok:true,message:"Award decision saved."};
}

export async function deleteCaApplicationAction(_previous:ReviewState,formData:FormData):Promise<ReviewState> {
  await requireRole(["super_admin"],"/admin/participants/campus-ambassadors");
  const input=z.object({id:z.uuid(),reference:z.string().regex(/^CA-(?:[0-9]{8}|[A-F0-9]{12})$/),confirmed:z.literal("on")}).safeParse({
    id:formData.get("id"),reference:formData.get("reference"),confirmed:formData.get("confirmed"),
  });
  if(!input.success)return {ok:false,message:"Confirm the CA application you want to delete."};
  const client=await createSupabaseServerClient();
  const {data,error}=await client.rpc("delete_campus_ambassador_application",{
    p_id:input.data.id,p_reference:input.data.reference,
  });
  if(error){
    console.error("CA application deletion failed",{code:error.code||"none",category:error.code==="23503"?"linked_record":error.code==="PGRST202"?"migration_missing":"database_error"});
    return {ok:false,message:error.code==="PGRST202"?"Apply the CA deletion migration before deleting applications.":"The application could not be deleted. No participant registration was removed."};
  }
  const result=z.object({state:z.string(),photo_path:z.string().optional()}).safeParse(data);
  if(!result.success)return {ok:false,message:"Could not confirm the deletion result. Refresh the list before trying again."};
  if(result.data.state!=="deleted")return {ok:false,message:result.data.state==="changed"?"This application changed. Refresh and review it before deleting.":"The application was not found. Refresh the list."};
  let photoCleanupPending=false;
  if(result.data.photo_path){
    const {error:storageError}=await createSupabaseAdminClient().storage.from("ca-private").remove([result.data.photo_path]);
    if(storageError){photoCleanupPending=true;console.error("CA private photo cleanup failed",{category:"storage_error",code:storageError.name});}
  }
  revalidateTag("content:festivals",{expire:0});
  revalidatePath("/admin/participants/campus-ambassadors");
  revalidatePath(`/admin/participants/campus-ambassadors/${input.data.id}`);
  redirect(`/admin/participants/campus-ambassadors?deleted=1${photoCleanupPending?"&photo_cleanup=pending":""}`);
}
