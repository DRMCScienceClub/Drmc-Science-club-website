import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";

export function newInvitationChallenge() {
  return { id: randomUUID(), nonce: randomBytes(24).toString("base64url") };
}

export function invitationKindForAccount(hasProfile: boolean, earlier: Array<{ kind: string; status: string }>) {
  return !hasProfile || (earlier.some((entry) => entry.kind === "new") && !earlier.some((entry) => entry.status === "accepted"))
    ? "new" : "existing";
}

export function invitationOtpTypeAllowed(kind: string, type: string | null) {
  return kind === "new" ? type === "invite" || type === "signup" || type === "magiclink" : type === "magiclink";
}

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

export function invitationLinkState(status: string | null, expiresAt: string | null, now = Date.now()) {
  if (status === "accepted") return "used";
  if (status === "revoked") return "revoked";
  if (status === "superseded") return "superseded";
  if (status === "pending" && expiresAt && new Date(expiresAt).getTime() <= now) return "expired";
  return status === "pending" ? "pending" : "invalid";
}
