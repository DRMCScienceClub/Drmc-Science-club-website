"use server";

import {randomInt,randomUUID} from "node:crypto";
import {createSupabaseAdminClient} from "@/lib/supabase/admin";
import {caApplicationSchema,caSettingsSchema,validCaPhotoInput} from "@/lib/campus-ambassador";
import {normalizeContactPhone} from "@/lib/registration-phone";
import {MAX_IMAGE_UPLOAD_BYTES,validateMediaBytes} from "@/lib/media/validation";
import {sendCaVerification,type CaEmailDelivery} from "@/lib/ca-email-verification";

export type CaSubmissionState={ok:boolean;message:string;reference?:string;email?:string;emailDelivery?:CaEmailDelivery};
export async function submitCaApplication(_previous:CaSubmissionState,formData:FormData):Promise<CaSubmissionState> {
  const festivalSlug=String(formData.get("festival")??"");
  if(!/^[a-z0-9-]{1,200}$/.test(festivalSlug)) return {ok:false,message:"Invalid festival."};
  const parsed=caApplicationSchema.safeParse({
    name:String(formData.get("name")??""),email:String(formData.get("email")??""),
    phone:String(formData.get("phone")??""),institution:String(formData.get("institution")??""),
    facebookUrl:String(formData.get("facebookUrl")??"").trim(),
    previousAmbassador:String(formData.get("previousAmbassador")??""),
    willingToPromote:String(formData.get("willingToPromote")??""),
    motivation:String(formData.get("motivation")??""),
  });
  if(!parsed.success) return {ok:false,message:parsed.error.issues[0]?.message??"Check the required answers."};
  const photo=formData.get("photo");
  if(!(photo instanceof File)||!validCaPhotoInput(photo)) return {ok:false,message:"Upload a JPEG, PNG, WebP, or AVIF photo of 1 MB or smaller."};
  let bytes:Uint8Array;
  let image:{mimeType:string;extension:string;isImage:boolean};
  try {
    bytes=new Uint8Array(await photo.arrayBuffer());
    image=validateMediaBytes(bytes,photo.type||null,MAX_IMAGE_UPLOAD_BYTES);
    if(!image.isImage) throw new Error("A photo is required.");
  } catch {return {ok:false,message:"Choose a valid JPEG, PNG, WebP, or AVIF photo of 1 MB or smaller."};}
  const client=createSupabaseAdminClient();
  const {data:festival,error:festivalError}=await client.from("festivals").select("id,data,status,published_at").eq("slug",festivalSlug).maybeSingle();
  const settings=caSettingsSchema.safeParse(festival?.data?.campusAmbassador);
  if(festivalError||!festival||festival.status!=="published"||!festival.published_at||new Date(festival.published_at)>new Date()||
      !settings.success||!settings.data.open) return {ok:false,message:"Campus Ambassador applications are not open for this festival."};
  const path=`${festival.id}/${randomUUID()}.${image.extension}`;
  const uploaded=await client.storage.from("ca-private").upload(path,bytes,{contentType:image.mimeType,upsert:false});
  if(uploaded.error) return {ok:false,message:"The photo could not be uploaded. Please try again."};
  let reference="";
  let error: {code?:string;message:string}|null=null;
  for(let attempt=0;attempt<5;attempt++) {
    reference=`CA-${randomInt(10_000_000,100_000_000)}`;
    const result=await client.from("campus_ambassador_applications").insert({
      festival_id:festival.id,reference_code:reference,applicant_name:parsed.data.name,
      email:parsed.data.email,phone:normalizeContactPhone(parsed.data.phone),institution:parsed.data.institution,
      facebook_url:parsed.data.facebookUrl,previous_ambassador:parsed.data.previousAmbassador==="yes",
      willing_to_promote:parsed.data.willingToPromote==="yes",motivation:parsed.data.motivation,
      photo_path:path,
    });
    error=result.error;
    if(!error||error.code!=="23505"||!error.message.includes("reference_code"))break;
  }
  if(error) {
    await client.storage.from("ca-private").remove([path]);
    return {ok:false,message:error.code==="23505"?"An active application already exists for this email and festival.":"The application could not be saved. Please try again."};
  }
  const emailDelivery=await sendCaVerification(reference,parsed.data.email);
  return {ok:true,message:"Your Campus Ambassador details were saved pending email verification. Save this reference for follow-up. Verification accepts your registration and enables the reference for referrals.",reference,email:parsed.data.email,emailDelivery};
}
