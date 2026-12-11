import type { EmailOtpType } from "@supabase/supabase-js";
import { type NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { completeInvitation, invitationTokenMatches, pendingInvitation } from "@/lib/auth/admin-invitations";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const tokenHash = request.nextUrl.searchParams.get("token_hash");
  const type = request.nextUrl.searchParams.get("type") as EmailOtpType | null;
  const invitationId = request.nextUrl.searchParams.get("invitation");
  const destination = request.nextUrl.clone();
  destination.search = "";

  if (tokenHash && type === "recovery") {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "recovery" });
    if (!error) {
      destination.pathname = "/auth/reset-password";
      return NextResponse.redirect(destination);
    }
    destination.pathname = "/admin/login";
    destination.searchParams.set("reset", "invalid");
    return NextResponse.redirect(destination);
  }

  const pending = invitationId ? await pendingInvitation(invitationId) : null;
  if (tokenHash && invitationId && pending && invitationTokenMatches(pending.token_digest, tokenHash) &&
      type === (pending.kind === "new" ? "invite" : "magiclink")) {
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
  }

  destination.pathname = "/admin/login";
  destination.searchParams.set("invite", "invalid");
  return NextResponse.redirect(destination);
}
