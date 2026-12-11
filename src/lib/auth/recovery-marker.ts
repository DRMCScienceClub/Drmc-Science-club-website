import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

export const recoveryCookie = "admin_password_recovery";
const maxAgeSeconds = 600;

function signature(value: string) {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) throw new Error("Password recovery signing is not configured.");
  return createHmac("sha256", secret).update(value).digest("hex");
}

export function recoveryMarker(userId: string) {
  const value = `${userId}.${Math.floor(Date.now() / 1000) + maxAgeSeconds}`;
  return `${value}.${signature(value)}`;
}

export function isValidRecoveryMarker(marker: string | undefined, userId: string) {
  if (!marker) return false;
  const [id, expiry, digest, extra] = marker.split(".");
  if (extra || id !== userId || !/^\d+$/.test(expiry ?? "") || Number(expiry) < Date.now() / 1000 || !/^[0-9a-f]{64}$/.test(digest ?? "")) return false;
  const expected = Buffer.from(signature(`${id}.${expiry}`), "hex");
  return timingSafeEqual(expected, Buffer.from(digest!, "hex"));
}
