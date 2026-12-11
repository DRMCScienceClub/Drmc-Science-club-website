"use server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { canonicalSiteOrigin } from "@/lib/auth/admin-invitations";

export async function requestPasswordResetAction(_previous: { message?: string }, formData: FormData) {
  const email = z.email().safeParse(formData.get("email"));
  if (!email.success) return { message: "Enter a valid email address." };
  let redirectTo: string;
  try {
    redirectTo = new URL("/auth/reset-password", canonicalSiteOrigin()).toString();
  } catch {
    return { message: "Password reset is temporarily unavailable. Please contact a super administrator." };
  }
  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.resetPasswordForEmail(email.data, { redirectTo });
    if (error) {
      console.error("Administrator password reset request failed", { code: error.code });
      return { message: "Password reset email is temporarily unavailable. Please try again later or contact a super administrator." };
    }
  } catch (error) {
    console.error("Administrator password reset request failed", { type: error instanceof Error ? error.name : "unknown" });
    return { message: "Password reset email is temporarily unavailable. Please try again later or contact a super administrator." };
  }
  return { message: "If this address has an account, check its inbox or spam folder for a reset link. If no email arrives, contact a super administrator." };
}
