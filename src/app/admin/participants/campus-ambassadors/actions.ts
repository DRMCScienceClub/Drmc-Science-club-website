"use server";

import {revalidatePath,revalidateTag} from "next/cache";
import {requireRole} from "@/lib/auth";
import {createSupabaseServerClient} from "@/lib/supabase/server";
import {createSupabaseAdminClient} from "@/lib/supabase/admin";
import {caAwardAssignmentSchema,caReviewSchema} from "@/lib/campus-ambassador";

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
