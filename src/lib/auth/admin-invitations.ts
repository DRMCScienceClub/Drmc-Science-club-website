import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { invitationLinkState, validatedSiteOrigin } from "@/lib/auth/admin-invitation-utils";
export { invitationTokenDigest, invitationTokenMatches } from "@/lib/auth/admin-invitation-utils";

export const INVITE_LIFETIME_MINUTES = 60;
export function canonicalSiteOrigin() {
  return validatedSiteOrigin(process.env.NEXT_PUBLIC_SITE_URL?.trim());
}

export function invitationDestination() {
  const url = new URL("/auth/confirm", canonicalSiteOrigin());
  return url.toString();
}

export async function pendingInvitation(id: string, userId?: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const admin = createSupabaseAdminClient();
  const { data } = await admin.from("admin_invitations").select("*").eq("id", id).eq("status", "pending").maybeSingle();
  if (!data || new Date(data.expires_at).getTime() <= Date.now() || (userId && data.auth_user_id !== userId)) return null;
  return data;
}

export async function invitationFailureReason(id: string | null) {
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return "invalid";
  const admin = createSupabaseAdminClient();
  const { data } = await admin.from("admin_invitations").select("status,expires_at").eq("id", id).maybeSingle();
  const state = invitationLinkState(data?.status ?? null, data?.expires_at ?? null);
  return state === "pending" ? "invalid" : state;
}

export async function completeInvitation(id: string, userId: string) {
  const invitation = await pendingInvitation(id, userId);
  if (!invitation) return false;
  const admin = createSupabaseAdminClient();
  const { data: authUser, error: authError } = await admin.auth.admin.getUserById(userId);
  if (authError || authUser.user?.email?.toLowerCase() !== invitation.email.toLowerCase()) return false;
  const { data: currentProfile, error: profileReadError } = await admin.from("profiles")
    .select("role,is_active").eq("id", userId).maybeSingle();
  if (profileReadError || !currentProfile || currentProfile.is_active ||
      (currentProfile.role === "super_admin" && invitation.role !== "super_admin")) return false;
  // Claim the one-use invitation before granting access. A retry cannot claim it again.
  const { data: claimed, error: claimError } = await admin.from("admin_invitations")
    .update({ status: "accepted", accepted_at: new Date().toISOString() })
    .eq("id", id).eq("status", "pending").gt("expires_at", new Date().toISOString()).select("id").maybeSingle();
  if (claimError || !claimed) return false;
  const { data: activatedProfile, error: profileError } = await admin.from("profiles").update({
    role: invitation.role, display_name: invitation.display_name, is_active: true,
  }).eq("id", userId).eq("role", currentProfile.role).eq("is_active", false).select("id").maybeSingle();
  if (profileError || !activatedProfile) {
    await admin.from("admin_invitations").update({ status: "pending", accepted_at: null }).eq("id", id);
    console.error("Administrator invitation profile activation failed", { code: profileError?.code ?? "missing_profile" });
    return false;
  }
  const { error: auditError } = await admin.from("audit_logs").insert({
    actor_id: invitation.invited_by, actor_email: null, action: "accept_administrator_invitation",
    entity_type: "profiles", entity_id: userId,
    before_data: null, after_data: { role: invitation.role, invitation_id: id },
  });
  if (auditError) console.error("Administrator invitation audit write failed", { code: auditError.code });
  return true;
}
