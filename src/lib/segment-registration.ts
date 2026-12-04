import type {FestivalRegistration} from "@/types/content";

type Settings = {registrationMode?:unknown; minMembers?:unknown; maxMembers?:unknown; sameInstitution?:unknown};
export function registrationRules(s:Settings) {
  if(s.registrationMode==="individual") return {team:false,min:1,max:1,sameInstitution:false};
  const min=s.minMembers, max=s.maxMembers;
  if(s.registrationMode==="team" && typeof min==="number" && Number.isInteger(min) &&
    typeof max==="number" && Number.isInteger(max) && min>=1 && max>=min && max<=100 &&
    (s.sameInstitution===undefined || typeof s.sameInstitution==="boolean"))
    return {team:true,min,max,sameInstitution:s.sameInstitution===true};
  return null;
}
export function registrationState(f:FestivalRegistration,s:Settings) {
  const now=Date.now();
  if(f.status!=="open" || s.registrationMode==="closed" ||
    (f.opensAt && !(Date.parse(f.opensAt)<=now)) || (f.closesAt && !(now<Date.parse(f.closesAt)))) return "unavailable";
  if(f.href) return "external";
  return registrationRules(s) ? "ready" : "incomplete";
}
