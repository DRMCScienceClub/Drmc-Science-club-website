"use server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { canonicalSiteOrigin } from "@/lib/auth/admin-invitations";

export async function requestPasswordResetAction(_previous: { message?: string }, formData: FormData) {
  const email = z.email().safeParse(formData.get("email"));
  if (!email.success) return { message: "Enter a valid email address." };
  try {
    const redirectTo = new URL("/auth/reset-password", canonicalSiteOrigin()).toString();
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.resetPasswordForEmail(email.data, { redirectTo });
    if (error) console.error("Administrator password reset request failed", { code: error.code });
  } catch (error) {
    console.error("Administrator password reset request failed", { type: error instanceof Error ? error.name : "unknown" });
  }
  return { message: "If this address has an account, a password reset email will arrive shortly. Check your inbox and spam folder." };
}
