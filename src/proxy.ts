import { NextResponse, type NextRequest } from "next/server";
import { refreshSupabaseSession } from "@/lib/supabase/proxy";
import { safeAdminReturnPath } from "@/lib/auth/safe-return-path";
import { isPublicAdminPath } from "@/lib/auth/public-admin-path";

export async function proxy(request: NextRequest) {
  const { response, isAuthenticated, configured } =
    await refreshSupabaseSession(request);
  const pathname = request.nextUrl.pathname;
  if (pathname.startsWith("/admin") && !isPublicAdminPath(pathname) && !isAuthenticated) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/admin/login";
    loginUrl.search = "";
    loginUrl.searchParams.set("returnTo", safeAdminReturnPath(pathname));
    if (!configured) loginUrl.searchParams.set("setup", "required");
    const redirect = NextResponse.redirect(loginUrl);
    redirect.headers.set("Cache-Control", "private, no-store, max-age=0, must-revalidate");
    return redirect;
  }

  // A valid Supabase session does not necessarily belong to an active
  // administrator. Keep the login route reachable so the server-side login
  // action can verify the profile and sign out inactive or unauthorized users
  // instead of bouncing them between /admin and /admin/login.
  response.headers.set("Cache-Control", "private, no-store, max-age=0, must-revalidate");
  return response;
}

export const config = {
  matcher: ["/admin/:path*"],
};
