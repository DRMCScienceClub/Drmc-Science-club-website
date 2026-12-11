import { createHash, timingSafeEqual } from "node:crypto";

export function invitationTokenDigest(token: string) { return createHash("sha256").update(token).digest("hex"); }
export function invitationTokenMatches(expected: string, token: string) {
  const a = Buffer.from(expected, "hex");
  const b = Buffer.from(invitationTokenDigest(token), "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

export function validatedSiteOrigin(raw: string | undefined) {
  if (!raw) throw new Error("NEXT_PUBLIC_SITE_URL is required for administrator invitations.");
  const url = new URL(raw);
  if (url.username || url.password || url.search || url.hash || url.pathname !== "/" ||
      (url.protocol !== "https:" && !(url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname)))) {
    throw new Error("NEXT_PUBLIC_SITE_URL must be an HTTPS site origin (or localhost for development).");
  }
  return url.origin;
}
