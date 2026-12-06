"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function logoutAction(): Promise<{ok:boolean;message?:string}> {
  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.signOut({scope:"local"});
    if (error) return {ok:false,message:"Log out could not be completed. Please try again."};
    revalidatePath("/admin", "layout");
    return {ok:true};
  } catch {
    return {ok:false,message:"Log out could not be completed. Please try again."};
  }
}
