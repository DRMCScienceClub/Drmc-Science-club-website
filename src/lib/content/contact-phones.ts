import { normalizeContactPhone } from "@/lib/registration-phone";

export const roleContactDefinitions = [
  { key: "clubModerator", label: "Club Moderator" },
  { key: "clubPresident", label: "Club President" },
  { key: "webDevelopmentSecretary", label: "Web Development Secretary" },
] as const;

export type RoleContactKey = (typeof roleContactDefinitions)[number]["key"];
export type PrivateRoleContact = { phone: string; showPublicly: boolean };
export type PrivateRoleContacts = Record<RoleContactKey, PrivateRoleContact>;
export type PublicRoleContact = { role: RoleContactKey; label: string; phone: string; displayPhone: string };

export function normalizeGeneralContactPhone(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return "";
  const mobile = normalizeContactPhone(trimmed);
  if (mobile) return mobile;
  // Keep the existing club landline format valid when an editor saves without changing it.
  if (/^\+880\s?2(?:[\s-]?\d){8}$/.test(trimmed)) return trimmed;
  return null;
}

export function displayBangladeshMobile(phone: string) {
  const normalized = normalizeContactPhone(phone);
  return normalized ? `${normalized.slice(3, 8)} ${normalized.slice(8)}` : "";
}

export function parsePrivateRoleContacts(value: unknown): PrivateRoleContacts {
  const source = value && typeof value === "object" ? value as Record<string, unknown> : {};
  return Object.fromEntries(roleContactDefinitions.map(({ key }) => {
    const item = source[key] && typeof source[key] === "object" ? source[key] as Record<string, unknown> : {};
    const phone = typeof item.phone === "string" ? normalizeContactPhone(item.phone) ?? "" : "";
    return [key, { phone, showPublicly: Boolean(phone && item.showPublicly === true) }];
  })) as PrivateRoleContacts;
}

export function approvedRoleContacts(contacts: PrivateRoleContacts): PublicRoleContact[] {
  return roleContactDefinitions.flatMap(({ key, label }) => {
    const item = contacts[key];
    const phone = normalizeContactPhone(item.phone);
    return item.showPublicly && phone ? [{ role: key, label, phone, displayPhone: displayBangladeshMobile(phone) }] : [];
  });
}

export function parsePublicRoleContacts(value: unknown): PublicRoleContact[] {
  if (!Array.isArray(value)) return [];
  const byRole = new Map<string, Record<string, unknown>>();
  for (const item of value) {
    if (item && typeof item === "object") {
      const record = item as Record<string, unknown>;
      if (typeof record.role === "string") byRole.set(record.role, record);
    }
  }
  return roleContactDefinitions.flatMap(({ key, label }) => {
    const item = byRole.get(key);
    const phone = typeof item?.phone === "string" ? normalizeContactPhone(item.phone) : null;
    return phone ? [{ role: key, label, phone, displayPhone: displayBangladeshMobile(phone) }] : [];
  });
}
