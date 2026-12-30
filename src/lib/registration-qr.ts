import {PRODUCTION_SITE_ORIGIN} from "@/lib/site-origin";
import {caReferencePattern} from "@/lib/campus-ambassador";

export function campusAmbassadorQrUrl(reference:string):string {
  if(!caReferencePattern.test(reference)) throw new Error("Invalid Campus Ambassador reference.");
  return new URL(`/q/${reference}`,PRODUCTION_SITE_ORIGIN).toString();
}
