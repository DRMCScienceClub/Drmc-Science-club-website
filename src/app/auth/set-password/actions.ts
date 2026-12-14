"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { completeInvitation, invitationFailureReason, pendingInvitation } from "@/lib/auth/admin-invitations";

const passwordSchema = z.object({
  password: z.string().min(8, "Use at least 8 characters.").max(128),
  confirm_password: z.string(),
}).refine((value) => value.password === value.confirm_password, {
  message: "The passwords do not match.",
  path: ["confirm_password"],
});

export type SetPasswordFormState = {
  message?: string;
  fieldErrors?: Record<string, string[]>;
};

export async function setInvitedAdministratorPasswordAction(
  _previous: SetPasswordFormState,
  formData: FormData,
): Promise<SetPasswordFormState> {
  const parsed = passwordSchema.safeParse({
    password: formData.get("password"),
    confirm_password: formData.get("confirm_password"),
  });
  if (!parsed.success) {
    return {
      message: "Please correct the password fields.",
      fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<string, string[]>,
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error: userError } = await supabase.auth.getUser();
  if (userError || !data.user) {
    return { message: "This invitation session has expired. Ask a super administrator to send a new invitation." };
  }
  const invitationId = String(formData.get("invitation") ?? "");
  const invitation = await pendingInvitation(invitationId, data.user.id);
  if (!invitation || invitation.kind !== "new") {
    const reason = await invitationFailureReason(invitationId);
    return { message: reason === "expired" ? "This invitation has expired. Request a new one." : reason === "revoked" ? "This invitation was revoked. Request a new one." : reason === "superseded" ? "This link was replaced. Open the latest invitation email." : reason === "used" ? "This invitation has already been used." : "This invitation is invalid. Request a new one." };
  }

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { message: `The password could not be saved: ${error.message}` };

  if (!(await completeInvitation(invitationId, data.user.id))) return { message: "Your password was saved, but administrator access could not be activated. Contact a super administrator." };

  await supabase.auth.signOut();
  redirect("/admin/login?invite=accepted");
}
