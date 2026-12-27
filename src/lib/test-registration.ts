import {z} from "zod";
import {registrationClasses,registrationCategories,registrationRules,validateRegistrationSelection} from "./segment-registration";
import {normalizeContactPhone} from "./registration-phone";

export const testMemberSchema=z.object({name:z.string().trim().min(2).max(120),institution:z.string().trim().min(2).max(180),grade:z.enum(registrationClasses),category:z.enum(registrationCategories),email:z.email().max(254).transform(v=>v.toLowerCase()),phone:z.string().trim().max(24)});
export const testRegistrationSchema=z.object({request:z.uuid(),festival:z.uuid(),segment:z.string().min(1).max(200),team:z.string().trim().max(100),projectType:z.string().max(40),members:z.array(testMemberSchema).min(1).max(100)});
export function validateTestRoster(settings:Parameters<typeof registrationRules>[0],entry:z.infer<typeof testRegistrationSchema>):string|null {
  const rules=registrationRules(settings);
  if(!rules)return "Configure this segment’s registration mode and eligibility before creating a test registration.";
  if(entry.members.length<rules.min||entry.members.length>rules.max||(!rules.team&&entry.team)|| (rules.team&&!entry.team))return `Use ${rules.min}–${rules.max} members${rules.team?" and a team name":""}.`;
  if(validateRegistrationSelection(settings,entry.members,entry.projectType))return "Choose eligible classes, categories and a valid project type.";
  const leader=entry.members[0];
  if(!normalizeContactPhone(leader.phone)||entry.members.some(m=>m.phone&&!normalizeContactPhone(m.phone)))return "Enter a valid Bangladesh contact phone number. The leader’s number is required.";
  if(rules.sameInstitution&&entry.members.some(m=>m.institution.toLowerCase()!==leader.institution.toLowerCase()))return "This segment requires members from the same institution.";
  if(!rules.allowMixedClasses&&entry.members.some(m=>m.grade!==leader.grade||m.category!==leader.category))return "This segment requires the same class and category for every member.";
  const keys=entry.members.map(m=>JSON.stringify([m.name.trim().normalize("NFKC").replace(/\s+/g," ").toLowerCase(),m.institution.trim().normalize("NFKC").replace(/\s+/g," ").toLowerCase(),m.grade]));
  if(new Set(keys).size!==keys.length)return "The same participant appears more than once in this team.";
  return null;
}

export const duplicateTestRegistrationSchema=z.object({id:z.uuid(),copies:z.number().int().min(1).max(100),request:z.uuid()});
