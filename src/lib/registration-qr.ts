import {PRODUCTION_SITE_ORIGIN} from "@/lib/site-origin";

export function participantQrUrl(number:string):string {
  if(!/^[A-Z0-9]{10,20}$/.test(number)) throw new Error("Invalid registration number.");
  return new URL(`/q/${number}`,PRODUCTION_SITE_ORIGIN).toString();
}

export function campusAmbassadorQrUrl(reference:string):string {
  if(!/^CA-[A-F0-9]{12}$/.test(reference)) throw new Error("Invalid Campus Ambassador reference.");
  return new URL(`/q/${reference}`,PRODUCTION_SITE_ORIGIN).toString();
}
