import type {FestivalRegistration,FestivalStatus} from "@/types/content";
import {parseDhakaDateTime} from "@/lib/dhaka-time";

export const registrationCategories=["Primary","Junior","Secondary","Senior"] as const;
export const classRanges={Primary:["3","4","5"],Junior:["6","7","8"],Secondary:["9","10"],Senior:["11","12","University"]} as const;
export const registrationClasses=[...classRanges.Primary,...classRanges.Junior,...classRanges.Secondary,...classRanges.Senior] as const;
export const projectDisplayTypes=["Mechanical","Non-mechanical","IT"] as const;
export type RegistrationCategory=typeof registrationCategories[number];
export type ProjectDisplayType=typeof projectDisplayTypes[number];
export function categoryForClass(grade:string):RegistrationCategory|null {
  return registrationCategories.find(category=>(classRanges[category] as readonly string[]).includes(grade))??null;
}
export function projectTypesForCategory(category:string,kind?:string):readonly ProjectDisplayType[] {
  return kind==="project-display" && (category==="Secondary" || category==="Senior") ? projectDisplayTypes : [];
}
export function offeredCategories(s:Settings):RegistrationCategory[] {
  const rules=s.categoryRules, classes=s.eligibleClasses;
  if(Array.isArray(rules) && rules.length)
    return registrationCategories.filter(category=>rules.some((rule:unknown)=>typeof rule==="object" && rule!==null && "name" in rule && rule.name===category));
  if(Array.isArray(classes))
    return registrationCategories.filter(category=>classes.some((grade:unknown)=>typeof grade==="string" && categoryForClass(grade)===category));
  return [];
}
export function fixedCategoryRules(categories:readonly RegistrationCategory[]):CategoryRule[] {
  return registrationCategories.filter(category=>categories.includes(category)).map(name=>({name,classes:[...classRanges[name]]}));
}
export function validateRegistrationSelection(settings:Settings,members:readonly {grade:string;category:string}[],projectType:string):string|null {
  if(!savedEligibilityRules(settings))return "invalid_eligibility";
  const offered=offeredCategories(settings);
  if(!members.length || members.some(member=>{
    const category=categoryForClass(member.grade);
    return category===null || member.category!==category || !offered.includes(category);
  })) return "invalid_eligibility";
  const kind=settings.registrationKind==="project-display"?"project-display":"standard";
  if(kind==="project-display" && new Set(members.map(member=>member.category)).size>1) return "invalid_eligibility";
  const allowed=projectTypesForCategory(members[0].category,kind);
  if(allowed.length ? !allowed.includes(projectType as ProjectDisplayType) : projectType!=="") return "invalid_project_type";
  return null;
}
export function festivalPhaseForSave(value:unknown):FestivalStatus {
  return value==="ongoing"||value==="completed"?value:"upcoming";
}
export type CategoryRule={name:typeof registrationCategories[number];classes:string[]};
type Settings = {registrationMode?:unknown; registrationKind?:unknown; minMembers?:unknown; maxMembers?:unknown; sameInstitution?:unknown; eligibleClasses?:unknown; categoryRules?:unknown; allowMixedClasses?:unknown};
export function eligibilityRules(s:Settings) {
  const offered=offeredCategories(s);
  if(!offered.length || (s.registrationKind!==undefined && s.registrationKind!=="standard" && s.registrationKind!=="project-display") ||
    (s.allowMixedClasses!==undefined && typeof s.allowMixedClasses!=="boolean")) return null;
  const categoryRules=fixedCategoryRules(offered);
  return {eligibleClasses:categoryRules.flatMap(rule=>rule.classes),categoryRules,
    registrationKind:s.registrationKind==="project-display"?"project-display" as const:"standard" as const,
    allowMixedClasses:s.allowMixedClasses===true};
}
export function categoriesForClass(rules:{categoryRules:CategoryRule[]},grade:string) {
  const category=categoryForClass(grade);
  return category && rules.categoryRules.some(rule=>rule.name===category)?[category]:[];
}
export function savedEligibilityRules(s:Settings) {
  const eligibility=eligibilityRules(s);
  if(!eligibility)return null;
  // The existing database RPC validates the saved arrays. A legacy segment
  // must be saved through the editor once before its newly fixed rules are open.
  const savedClasses=s.eligibleClasses, savedCategories=s.categoryRules;
  if(!Array.isArray(savedClasses) || !Array.isArray(savedCategories) ||
    savedClasses.length!==eligibility.eligibleClasses.length ||
    eligibility.eligibleClasses.some(grade=>!savedClasses.includes(grade)) ||
    savedCategories.length!==eligibility.categoryRules.length ||
    eligibility.categoryRules.some(rule=>!savedCategories.some((saved:unknown)=>{
      if(typeof saved!=="object" || saved===null || !("name" in saved) || !("classes" in saved) || !Array.isArray(saved.classes))return false;
      const classes:string[]=saved.classes;
      return saved.name===rule.name && classes.length===rule.classes.length && rule.classes.every(grade=>classes.includes(grade));
    }))) return null;
  return eligibility;
}
export function registrationRules(s:Settings) {
  const eligibility=savedEligibilityRules(s);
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
