import { z } from "zod";
import type {CategoryRule} from "@/lib/segment-registration";

export const sheetOptions = z.object({
  festival: z.string().uuid(),
  segment: z.string().min(1).max(200),
  category: z.string().trim().max(80),
  session: z.string().trim().max(80),
  venue: z.string().trim().max(100),
  pages: z.coerce.number().int().min(1).max(20),
  rows: z.coerce.number().int().min(1).max(36),
  start: z.coerce.number().int().min(1).max(999999),
});

export type FestivalChoice = {
  id: string; title: string; venue: string; session: string;
  segments: {slug: string; title: string; category: string; registrationMode?:"individual"|"team"|"closed"; minMembers?:number; maxMembers?:number; sameInstitution?:boolean; allowMixedClasses?:boolean; registrationKind?:"standard"|"project-display"; eligibleClasses:string[]; categoryRules:CategoryRule[]}[];
};
