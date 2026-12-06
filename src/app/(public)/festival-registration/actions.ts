"use server";
import {z} from "zod";
import {revalidatePath} from "next/cache";
import {createSupabaseServerClient} from "@/lib/supabase/server";

export async function respondToPlace(id:string,accept:boolean) {
  const parsed=z.uuid().safeParse(id);
  if(!parsed.success) return {message:"Invalid registration."};
  const client=await createSupabaseServerClient();
  const {data:user}=await client.auth.getUser();
  if(!user.user?.email || !user.user.email_confirmed_at) return {message:"Verify your email first."};
  const {data,error}=await client.rpc("respond_to_festival_place",{p_id:parsed.data,p_accept:accept});
  if(error || !data) return {message:"This invitation could not be updated. It may have expired."};
  revalidatePath("/festival-registration");
  return {message:accept?"Your place is verified.":"The team place was declined."};
}
