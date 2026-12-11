"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { cookies } from "next/headers";
import { recoveryCookie } from "@/lib/auth/recovery-marker";
const schema = z.object({ password: z.string().min(8, "Use at least 8 characters.").max(128), confirm: z.string() }).refine((value) => value.password === value.confirm, { path: ["confirm"], message: "Passwords do not match." });
export async function resetPasswordAction(_previous: { message?: string }, formData: FormData) {
  const parsed = schema.safeParse({ password: formData.get("password"), confirm: formData.get("confirm") });
  if (!parsed.success) return { message: parsed.error.issues[0]?.message ?? "Check the password fields." };
  const supabase = await createSupabaseServerClient();
  const { data, error: userError } = await supabase.auth.getUser();
  if (userError || !data.user) return { message: "This reset link is invalid or expired. Request a new one." };
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { message: "The password could not be changed. Request a new reset link." };
  (await cookies()).delete(recoveryCookie);
  await supabase.auth.signOut();
  redirect("/admin/login?reset=complete");
}
