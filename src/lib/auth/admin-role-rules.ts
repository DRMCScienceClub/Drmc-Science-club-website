export type AssignableAdminRole = "editor" | "executive_admin" | "super_admin";
export function mayAssignRole(actor: string, role: AssignableAdminRole) {
  return (actor === "executive_admin" || actor === "super_admin") &&
    (role !== "super_admin" || actor === "super_admin");
}

export function mayManageAccount(actor: string, targetRole: string) {
  return (actor === "executive_admin" || actor === "super_admin") &&
    (targetRole !== "super_admin" || actor === "super_admin");
}
