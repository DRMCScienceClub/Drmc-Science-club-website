import { registrationRules } from "./segment-registration";
import { PRODUCTION_SITE_ORIGIN } from "./site-origin";
import { caReferencePattern } from "./campus-ambassador";
import type { OlympiadChoice } from "./olympiad-registration";

export type SpotSegment = Parameters<typeof registrationRules>[0] & {
  instructions?: string;
  title: string;
  slug?: string;
  spotEnabled?: boolean;
  spotFee?: number;
  spotMode?: "individual" | "team";
  olympiadSection?: unknown;
  olympiadPublished?: unknown;
  olympiadEvents?: OlympiadChoice[];
};

// The festival-wide online window has no bearing on a staffed registration desk.
export function spotRules(segment: SpotSegment) {
  if (segment.spotEnabled !== true) return null;
  const olympiads = segment.olympiadSection === true;
  if (
    olympiads &&
    (segment.olympiadPublished !== true ||
      !Array.isArray(segment.olympiadEvents) ||
      !segment.olympiadEvents.some((e) => e?.enabled && e.groups?.length))
  )
    return null;
  const mode = olympiads
    ? "individual"
    : !segment.registrationMode || segment.registrationMode === "closed"
      ? segment.spotMode
      : segment.registrationMode;
  const rules = registrationRules({ ...segment, registrationMode: mode });
  const fee = olympiads ? 0 : segment.spotFee;
  if (!rules || fee === undefined || !Number.isSafeInteger(fee) || fee < 0 || fee > 1000000) return null;
  return { ...rules, fee };
}

export function feeLabel(fee: number) {
  return fee === 0 ? "Free Registration" : "BDT " + fee.toLocaleString("en-US");
}

export function displayRegistrationFee(value: string | undefined) {
  const fee=value?.trim()??"";
  if (/^\d+(?:\.0*)?$/.test(fee)) return fee==="0"?"Free":"BDT "+Number(fee).toLocaleString("en-US");
  return fee;
}

export function spotPath(festival: string, segment: string) {
  return "/admin/participants/spot/new/" + encodeURIComponent(festival) + "/" + encodeURIComponent(segment);
}

export function spotUrl(festival: string, segment: string) {
  return PRODUCTION_SITE_ORIGIN + spotPath(festival, segment);
}

// Only navigate to a locally constructed admin route, never to a scanned URL.
export function segmentScanPath(value: string) {
  if (!value.startsWith(PRODUCTION_SITE_ORIGIN)) return null;
  const path = value.slice(PRODUCTION_SITE_ORIGIN.length);
  const match = /^\/admin\/participants\/spot\/new\/([a-z0-9-]{1,200})\/([a-z0-9-]{1,200})$/.exec(path);
  return match ? spotPath(match[1], match[2]) : null;
}

const tokenPattern = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/;
const caPrefix = "DRMC:1:campus-ambassador:";
export function caPayload(token: string) {
  if (!tokenPattern.test(token)) throw new Error("Invalid QR token");
  return caPrefix + token;
}

export function parseCaCode(value: string, manual = false) {
  if (manual) {
    const code = value.trim().toUpperCase();
    return caReferencePattern.test(code) ? code : null;
  }
  const token = value.slice(caPrefix.length);
  return value.startsWith(caPrefix) && tokenPattern.test(token) ? token : null;
}

export type DeskRecord = {
  id: string;
  festival: string;
  name: string;
  number: string;
  institution: string;
  status: "unverified" | "accepted" | "verified";
  at?: string;
};

export type SpotReceipt = {
  segment: string;
  team: string;
  fee: number;
  payment: "paid" | "free";
  members: { name: string; number: string; category: string }[];
};
