import { normalizeContactPhone } from "@/lib/registration-phone";
import type { PublicRoleContact } from "@/lib/content/contact-phones";

export type ListedPhone = { label: string; display: string; href: string };

export function publicPhoneList(general: string, roles: readonly PublicRoleContact[]): ListedPhone[] {
  const seen = new Set<string>();
  const listed: ListedPhone[] = [];
  for (const role of roles) {
    const normalized = normalizeContactPhone(role.phone);
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    listed.push({ label: role.label, display: role.displayPhone, href: `tel:${normalized}` });
  }
  const raw = general.trim();
  if (raw) {
    const normalized = normalizeContactPhone(raw);
    const dial = normalized ?? raw.replace(/[\s()-]/g, "");
    const identity = normalized ?? dial;
    if (/^\+?\d+$/.test(dial) && !seen.has(identity)) {
      listed.push({ label: "General enquiries", display: raw, href: `tel:${dial}` });
    }
  }
  return listed;
}
