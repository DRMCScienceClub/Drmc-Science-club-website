export const contactPhoneHint = "Enter a number where the organizers can reach you. A parent or guardian’s number is also accepted.";

export function normalizeContactPhone(value: string): string | null {
  const compact = value.trim().replace(/[\s-]/g, "");
  if (/^01[3-9][0-9]{8}$/.test(compact)) return "+88" + compact;
  if (/^\+8801[3-9][0-9]{8}$/.test(compact)) return compact;
  return null;
}
