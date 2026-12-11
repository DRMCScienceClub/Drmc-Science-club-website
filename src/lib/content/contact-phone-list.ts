import { normalizeContactPhone } from "@/lib/registration-phone";
import type { PublicRoleContact } from "@/lib/content/contact-phones";

export type ListedPhone = { label: string; display: string; href: string };

export function publicPhoneList(roles: readonly PublicRoleContact[]): ListedPhone[] {
  const seen = new Set<string>();
  const listed: ListedPhone[] = [];
  for (const role of roles) {
    const normalized = normalizeContactPhone(role.phone);
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    listed.push({ label: role.label, display: role.displayPhone, href: `tel:${normalized}` });
  }
  return listed;
}
