import "server-only";
import nodemailer from "nodemailer";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { validatedSiteOrigin } from "@/lib/auth/admin-invitation-utils";
export { invitationTokenDigest, invitationTokenMatches } from "@/lib/auth/admin-invitation-utils";

export const INVITE_LIFETIME_MINUTES = 60;
export function canonicalSiteOrigin() {
  return validatedSiteOrigin(process.env.NEXT_PUBLIC_SITE_URL?.trim());
}

export function invitationDestination(id: string) {
  const url = new URL("/auth/confirm", canonicalSiteOrigin());
  url.searchParams.set("invitation", id);
  return url.toString();
}

export async function pendingInvitation(id: string, userId?: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const admin = createSupabaseAdminClient();
  const { data } = await admin.from("admin_invitations").select("*").eq("id", id).eq("status", "pending").maybeSingle();
  if (!data || new Date(data.expires_at).getTime() <= Date.now() || (userId && data.auth_user_id !== userId)) return null;
  return data;
}

export async function completeInvitation(id: string, userId: string) {
  const invitation = await pendingInvitation(id, userId);
  if (!invitation) return false;
  const admin = createSupabaseAdminClient();
  const { data: authUser, error: authError } = await admin.auth.admin.getUserById(userId);
  if (authError || authUser.user?.email?.toLowerCase() !== invitation.email.toLowerCase()) return false;
  // Claim the one-use invitation before granting access. A retry cannot claim it again.
  const { data: claimed, error: claimError } = await admin.from("admin_invitations")
    .update({ status: "accepted", accepted_at: new Date().toISOString() })
    .eq("id", id).eq("status", "pending").gt("expires_at", new Date().toISOString()).select("id").maybeSingle();
  if (claimError || !claimed) return false;
  const { error: profileError } = await admin.from("profiles").update({
    role: invitation.role, display_name: invitation.display_name, is_active: true,
  }).eq("id", userId);
  if (profileError) {
    await admin.from("admin_invitations").update({ status: "pending", accepted_at: null }).eq("id", id);
    console.error("Administrator invitation profile activation failed", { code: profileError.code });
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

export async function sendAdministratorInvitation(input: {
  email: string; name: string; inviter: string; role: string; link: string; expiresAt: Date;
}) {
  const user = process.env.REGISTRATION_SMTP_USER?.trim().toLowerCase();
  const pass = process.env.REGISTRATION_SMTP_APP_PASSWORD?.replace(/\s/g, "");
  if (!user || !/^\S+@gmail\.com$/.test(user) || !pass || pass.length !== 16) {
    throw new Error("Gmail SMTP is not configured for administrator invitations.");
  }
  const escape = (value: string) => value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!);
  const roleAccess: Record<string, string> = {
    contributor: "create and edit draft website content",
    editor: "edit and publish website content",
    super_admin: "manage website content and administrator access",
  };
  const expiry = input.expiresAt.toLocaleString("en-BD", { timeZone: "Asia/Dhaka", dateStyle: "medium", timeStyle: "short" });
  const transporter = nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true,
    auth: { user, pass }, connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 15_000 });
  const info = await transporter.sendMail({
    from: { name: "DRMC Science Club", address: user }, to: input.email,
    subject: "Invitation to administer the DRMC Science Club website",
    text: `Hello ${input.name},\n\n${input.inviter} invited you to administer the DRMC Science Club website as ${input.role}. This role can ${roleAccess[input.role]}.\n\nAccept invitation: ${input.link}\n\nThe link expires ${expiry} (Dhaka time). If you did not expect this invitation, ignore this email.`,
    html: `<div style="background:#eaf3f8;padding:24px 12px;font-family:Arial,sans-serif;color:#12263b"><div style="max-width:560px;margin:auto;background:#fff;border:1px solid #bfd9e4;border-radius:18px;padding:28px"><p style="color:#087f93;font-size:12px;font-weight:700;letter-spacing:2px">DRMC SCIENCE CLUB</p><h1 style="font-size:25px;line-height:1.25">You're invited to help manage the website</h1><p>Hello ${escape(input.name)},</p><p>${escape(input.inviter)} invited you as <strong>${escape(input.role.replace("_", " "))}</strong>. This role can ${escape(roleAccess[input.role])}.</p><p style="margin:28px 0"><a href="${escape(input.link)}" style="display:inline-block;background:#087f93;color:#fff;padding:14px 20px;border-radius:10px;font-weight:700;text-decoration:none">Accept invitation</a></p><p style="font-size:13px">This link expires ${escape(expiry)} (Dhaka time).</p><p style="font-size:12px;overflow-wrap:anywhere">If the button does not work, copy this link: <a href="${escape(input.link)}">${escape(input.link)}</a></p><p style="border-top:1px solid #dbe6ec;padding-top:16px;font-size:13px">If you did not expect this invitation, ignore this email.</p></div></div>`,
  });
  if (!info.accepted?.some((address) => address.toLowerCase() === input.email.toLowerCase())) {
    throw new Error("Gmail did not accept the invitation email.");
  }
}
