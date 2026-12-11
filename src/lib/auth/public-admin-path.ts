/** Admin authentication pages that must remain available before sign-in. */
export function isPublicAdminPath(pathname: string) {
  return pathname === "/admin/login" || pathname === "/admin/forgot-password";
}
