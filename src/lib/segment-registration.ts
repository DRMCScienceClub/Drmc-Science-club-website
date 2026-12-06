import type {FestivalRegistration,FestivalStatus} from "@/types/content";
import {parseDhakaDateTime} from "@/lib/dhaka-time";

export const registrationClasses=[...Array.from({length:12},(_,i)=>String(i+1)),"University"] as const;
export const registrationCategories=["Primary","Junior","Secondary","Senior"] as const;
export function festivalPhaseForSave(value:unknown):FestivalStatus {
  return value==="ongoing"||value==="completed"?value:"upcoming";
}
export type CategoryRule={name:typeof registrationCategories[number];classes:string[]};
type Settings = {registrationMode?:unknown; minMembers?:unknown; maxMembers?:unknown; sameInstitution?:unknown; eligibleClasses?:unknown; categoryRules?:unknown; allowMixedClasses?:unknown};
export function eligibilityRules(s:Settings) {
  const classes=s.eligibleClasses, categories=s.categoryRules;
  if(!Array.isArray(classes) || !classes.length ||
    classes.some(c=>!registrationClasses.includes(c)) || new Set(classes).size!==classes.length ||
    !Array.isArray(categories) || categories.some(r=>!r || typeof r!=="object" ||
      !registrationCategories.includes(r.name) || !Array.isArray(r.classes) || !r.classes.length ||
      r.classes.some((c:unknown)=>!classes.includes(c)) || new Set(r.classes).size!==r.classes.length) ||
    new Set(categories.map(r=>r.name)).size!==categories.length ||
    (categories.length>0 && classes.some(c=>!categories.some(r=>r.classes.includes(c)))) ||
    (s.allowMixedClasses!==undefined && typeof s.allowMixedClasses!=="boolean")) return null;
  return {eligibleClasses:classes as string[],categoryRules:categories as CategoryRule[],allowMixedClasses:s.allowMixedClasses===true};
}
export function categoriesForClass(rules:{categoryRules:CategoryRule[]},grade:string) {
  return rules.categoryRules.filter(r=>r.classes.includes(grade)).map(r=>r.name);
}
export function registrationRules(s:Settings) {
  const eligibility=eligibilityRules(s);
  if(!eligibility)return null;
  if(s.registrationMode==="individual") return {team:false,min:1,max:1,sameInstitution:false,...eligibility};
  const min=s.minMembers, max=s.maxMembers;
  if(s.registrationMode==="team" && typeof min==="number" && Number.isInteger(min) &&
    typeof max==="number" && Number.isInteger(max) && min>=1 && max>=min && max<=100 &&
    (s.sameInstitution===undefined || typeof s.sameInstitution==="boolean"))
    return {team:true,min,max,sameInstitution:s.sameInstitution===true,...eligibility};
  return null;
}
export function segmentDestinationState(f:FestivalRegistration,s:Settings,festivalStatus:string,publicationStatus?:string,now=Date.now()) {
  const closes=f.closesAt?parseDhakaDateTime(f.closesAt):undefined;
  const opens=f.opensAt?parseDhakaDateTime(f.opensAt):undefined;
  if(festivalStatus==="completed" || publicationStatus==="archived" || f.status==="closed" || s.registrationMode==="closed")return "results";
  if((f.opensAt && opens===undefined)||(f.closesAt && closes===undefined))return "unavailable";
  if(opens!==undefined && closes!==undefined && closes<=opens)return "unavailable";
  if(opens!==undefined&&now<opens)return "not-open";
  if(closes!==undefined&&now>=closes)return "results";
  if(f.status==="opening-soon")return "not-open";
  if(f.status!=="open")return "unavailable";
  if(f.href)return "external";
  return registrationRules(s)?"register":"incomplete";
}
