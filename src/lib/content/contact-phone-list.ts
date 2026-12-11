import { normalizeContactPhone } from "@/lib/registration-phone";
import { normalizeGeneralContactPhone } from "@/lib/content/contact-phones";
import type { PublicRoleContact } from "@/lib/content/contact-phones";

export type ListedPhone = { label: string; display: string; href: string };

export function publicPhoneList(general: string, roles: readonly PublicRoleContact[]): ListedPhone[] {
  const seen = new Set<string>();
  const listed: ListedPhone[] = [];
  const raw = general.trim();
  const normalizedGeneral = normalizeGeneralContactPhone(raw);
  if (normalizedGeneral) {
    const dial = normalizedGeneral.replace(/[\s()-]/g, "");
    listed.push({ label: "General enquiries", display: raw, href: `tel:${dial}` });
    seen.add(normalizedGeneral);
  }
  for (const role of roles) {
    const normalized = normalizeContactPhone(role.phone);
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    listed.push({ label: role.label, display: role.displayPhone, href: `tel:${normalized}` });
  }
  return listed;
}
