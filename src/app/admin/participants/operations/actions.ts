"use server";

import {z} from "zod";
import {revalidatePath} from "next/cache";
import {requireRole} from "@/lib/auth";
import {createSupabaseServerClient} from "@/lib/supabase/server";
import {registrationClasses,registrationCategories,validateRegistrationSelection} from "@/lib/segment-registration";
import {normalizeContactPhone} from "@/lib/registration-phone";

const paper=z.object({
  festival:z.uuid(),segment:z.string().min(1).max(200),name:z.string().trim().min(2).max(120),
  institution:z.string().trim().min(2).max(180),team:z.string().trim().max(100),
  grade:z.enum(registrationClasses),category:z.union([z.literal(""),z.enum(registrationCategories)]),projectType:z.string().max(40).default(""),
  email:z.email().max(254).transform(value=>value.trim().toLowerCase()),
  phone:z.string().trim().min(1).max(24).refine(value=>!!normalizeContactPhone(value)),
  sheet:z.string().trim().toUpperCase().regex(/^[A-F0-9]{8}$/),serial:z.coerce.number().int().min(1).max(1000500),
});
export async function transcribe(form:FormData) {
  await requireRole(["editor","super_admin"],"/admin/participants");
  if(!normalizeContactPhone(String(form.get("phone")??"")))
    return {message:"Enter a valid contact phone number (01XXXXXXXXX or +8801XXXXXXXXX)."};
  const input=paper.safeParse(Object.fromEntries(form));
  if(!input.success) return {message:"Check the participant details, eight-character sheet reference and positive serial number."};
  const v=input.data;
  const client=await createSupabaseServerClient();
  const {data:festival,error:festivalError}=await client.from("festivals").select("data").eq("id",v.festival).maybeSingle();
  if(festivalError || !festival) return {message:"Festival rules could not be loaded. Please retry."};
  const settings=(festival.data as {segments?:Array<Record<string,unknown>>})?.segments?.find(item=>item.slug===v.segment);
  const selectionError=settings?validateRegistrationSelection(settings,[v],v.projectType):"invalid_eligibility";
  if(selectionError) return {message:selectionError==="invalid_project_type"?"Choose a project type available for this Project Display category.":"The selected class or category is not eligible for this segment."};
  const {data,error}=await client.rpc("transcribe_festival_registration_club_rules",{
    p_festival:v.festival,p_segment:v.segment,p_name:v.name,p_institution:v.institution,
    p_team:v.team,p_sheet:v.sheet,p_serial:v.serial,p_confirm:form.get("confirm")==="on",p_grade:v.grade,p_category:v.category,
    p_email:v.email,p_phone:normalizeContactPhone(v.phone),p_project_type:v.projectType,
  });
  if(error?.message.includes("possible_duplicate")) return {duplicate:true,message:"A registration with this name and institution already exists in this segment. Check the directory before adding a different participant."};
  if(error?.message.includes("paper_row_used")) return {message:"This sheet and serial number have already been entered. Check the directory for the saved entry."};
  if(error?.message.includes("invalid_eligibility")) return {message:"This class and category are not eligible for the selected segment."};
  if(error?.message.includes("invalid_project_type")) return {message:"Choose a project type available for this Project Display category."};
  if(error?.message.includes("email_already_registered")) return {message:"This email is already registered for the selected segment."};
  if(error) return {message:"Entry could not be saved. Check that the segment still exists and try again."};
  revalidatePath("/admin/participants");
  const {data:row}=await client.from("festival_registrations").select("registration_number").eq("id",data).single();
  return {saved:true,message:"Registration saved, pending email verification. No.: "+(row?.registration_number??data)+". Ask the participant to visit Find my registration."};
}

export async function updatePhone(form:FormData) {
  await requireRole(["editor","super_admin"],"/admin/participants/operations");
  const id=z.uuid().safeParse(form.get("id"));
  const phone=normalizeContactPhone(String(form.get("phone")??""));
  if(!id.success || !phone) return {message:"Enter a valid Bangladesh mobile number (01XXXXXXXXX or +8801XXXXXXXXX)."};
  const client=await createSupabaseServerClient();
  const {data,error}=await client.rpc("update_festival_registration_phone",{p_id:id.data,p_phone:phone});
  if(error||!data) return {message:"Contact number could not be saved. Please retry."};
  revalidatePath("/admin/participants/operations");
  return {saved:true,message:"Contact number saved."};
}

export async function review(form:FormData) {
  await requireRole(["editor","super_admin"],"/admin/participants");
  const parsed=z.object({id:z.uuid(),revision:z.coerce.number().int().nonnegative(),attendance:z.enum(["unmarked","present","absent"]),remarks:z.string().trim().max(1000)}).safeParse(Object.fromEntries(form));
  if(!parsed.success) return {message:"Check the attendance and remarks."};
  const v=parsed.data;
  const client=await createSupabaseServerClient();
  const {data,error}=await client.rpc("review_festival_registration",{p_id:v.id,p_revision:v.revision,p_attendance:v.attendance,p_remarks:v.remarks});
  if(error) return {message:"Attendance could not be saved. Please retry."};
  if(!data) return {message:"This registration changed or was cancelled. Reload the page before editing again."};
  revalidatePath("/admin/participants/operations");
  revalidatePath("/admin/participants");
  return {saved:true,message:"Attendance and remarks saved."};
}

export async function cancelPlace(form:FormData){
  await requireRole(["editor","super_admin"],"/admin/participants");
  const id=z.uuid().safeParse(form.get("id"));
  if(!id.success || form.get("confirm")!=="on") return {message:"Confirm cancellation first."};
  const client=await createSupabaseServerClient();
  const {data,error}=await client.rpc("cancel_festival_place",{p_id:id.data});
  if(error||!data) return {message:"This place could not be cancelled. Reload the participant list."};
  revalidatePath("/admin/participants");revalidatePath("/admin/participants/operations");
  return {saved:true,message:"Registration cancelled. The email may register again for this segment."};
}
