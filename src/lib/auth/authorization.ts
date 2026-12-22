import "server-only";

import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { safeAdminReturnPath } from "@/lib/auth/safe-return-path";

export const adminRoles = ["super_admin", "executive_admin", "editor", "contributor"] as const;
export type AdminRole = (typeof adminRoles)[number];

export type AdminIdentity = {
  id: string;
  email: string | null;
  displayName: string | null;
  role: AdminRole;
};

function isAdminRole(value: unknown): value is AdminRole {
  return adminRoles.includes(value as AdminRole);
}

export async function getAdminIdentity(): Promise<AdminIdentity | null> {
  if (!isSupabaseConfigured()) {
    return null;
  }

  const supabase = await createSupabaseServerClient();
  // Check with Supabase Auth on every protected read rather than trusting only
  // locally decoded claims. Access JWTs can still live until their expiry.
  const { data: userData, error: userError } = await supabase.auth.getUser();
  const user = userData.user;

  if (userError || !user) {
    return null;
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, display_name, role, is_active")
    .eq("id", user.id)
    .eq("is_active", true)
    .maybeSingle();

  if (profileError || !profile || !isAdminRole(profile.role)) {
    return null;
  }

  return {
    id: user.id,
    email: user.email ?? null,
    displayName:
      typeof profile.display_name === "string" ? profile.display_name : null,
    role: profile.role,
  };
}

export async function requireAdmin(returnTo = "/admin") {
  const destination = encodeURIComponent(safeAdminReturnPath(returnTo));
  if (!isSupabaseConfigured()) {
    redirect(`/admin/login?setup=required&returnTo=${destination}`);
  }

  const identity = await getAdminIdentity();
  if (!identity) {
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase.auth.getUser();
    redirect(`/admin/login?${data.user ? "access=denied&" : ""}returnTo=${destination}`);
  }

  return identity;
}

export async function requireRole(
  allowedRoles: readonly AdminRole[],
  returnTo = "/admin",
) {
  const identity = await requireAdmin(returnTo);

  // Executive admins inherit editorial access. Super-admin checks remain exact.
  if (!allowedRoles.includes(identity.role) && !(identity.role === "executive_admin" && allowedRoles.includes("editor"))) {
    throw new Error("You do not have permission to perform this action.");
  }

  return identity;
}
