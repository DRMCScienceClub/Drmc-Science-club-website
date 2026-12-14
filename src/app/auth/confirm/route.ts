import type { EmailOtpType } from "@supabase/supabase-js";
import { type NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { completeInvitation, invitationFailureReason, invitationTokenMatches, pendingInvitation } from "@/lib/auth/admin-invitations";
import { invitationOtpTypeAllowed } from "@/lib/auth/admin-invitation-utils";
import { recoveryCookie, recoveryMarker } from "@/lib/auth/recovery-marker";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const tokenHash = request.nextUrl.searchParams.get("token_hash");
  const type = request.nextUrl.searchParams.get("type") as EmailOtpType | null;
  const invitationId = request.nextUrl.searchParams.get("invitation");
  const nonce = request.nextUrl.searchParams.get("nonce");
  const destination = request.nextUrl.clone();
  destination.search = "";

  if (tokenHash && type === "recovery") {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "recovery" });
    if (!error && data.user) {
      destination.pathname = "/auth/reset-password";
      const response = NextResponse.redirect(destination);
      response.cookies.set(recoveryCookie, recoveryMarker(data.user.id), {
        httpOnly: true, secure: destination.protocol === "https:", sameSite: "lax", path: "/", maxAge: 600,
      });
      return response;
    }
    destination.pathname = "/admin/login";
    destination.searchParams.set("reset", "invalid");
    return NextResponse.redirect(destination);
  }

  const pending = invitationId ? await pendingInvitation(invitationId) : null;
  // A first invitation uses Supabase's invite token. A renewed invitation for
  // an existing, still inactive Auth user uses a magic link before password setup.
  if (tokenHash && type && nonce && invitationId && pending && invitationTokenMatches(pending.token_digest, nonce) &&
      invitationOtpTypeAllowed(pending.kind, type)) {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
    const invitation = await pendingInvitation(invitationId, data.user?.id);
    if (!error && data.user && invitation) {
      if (invitation.kind === "existing") {
        const accepted = await completeInvitation(invitationId, data.user.id);
        await supabase.auth.signOut();
        if (accepted) {
          destination.pathname = "/admin/login";
          destination.searchParams.set("invite", "accepted");
          return NextResponse.redirect(destination);
        }
      } else {
        destination.pathname = "/auth/set-password";
        destination.searchParams.set("invitation", invitationId);
        return NextResponse.redirect(destination);
      }
    }
    await supabase.auth.signOut();
    destination.pathname = "/admin/login";
    destination.searchParams.set("invite", error?.code === "otp_expired" ? "expired" : await invitationFailureReason(invitationId));
    return NextResponse.redirect(destination);
  }

  destination.pathname = "/admin/login";
  destination.searchParams.set("invite", await invitationFailureReason(invitationId));
  return NextResponse.redirect(destination);
}
