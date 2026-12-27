import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { FestivalChoice } from "./options";
import { z } from "zod";
import {registrationCategories,savedEligibilityRules} from "@/lib/segment-registration";

const segment = z.object({ slug: z.string().min(1), title: z.string().min(1), category: z.string().nullish(),registrationMode:z.enum(["individual","team","closed"]).optional(),minMembers:z.number().optional(),maxMembers:z.number().optional(),sameInstitution:z.boolean().optional(),allowMixedClasses:z.boolean().optional(),registrationKind:z.enum(["standard","project-display"]).optional(),eligibleClasses:z.array(z.string()).optional(),categoryRules:z.array(z.object({name:z.enum(registrationCategories),classes:z.array(z.string())})).optional() });
export async function loadFestivals(): Promise<FestivalChoice[]> {
  const client = await createSupabaseServerClient();
  const { data, error } = await client.from("festivals")
    .select("id,title,venue,starts_at,data,festival_segments(slug,title,category,sort_order)")
    .order("starts_at", { ascending: false, nullsFirst: false })
    .order("sort_order", { referencedTable: "festival_segments" });
  if (error) throw new Error("Unable to load festival programmes.");
  return data.map(row => {
    const items = Array.isArray(row.data?.segments) && row.data.segments.length ? row.data.segments : row.festival_segments;
    const segments = (Array.isArray(items) ? items : []).flatMap(item => {
      const parsed = segment.safeParse(item);
      const rules=parsed.success?savedEligibilityRules(parsed.data):null;
      return parsed.success ? [{ ...parsed.data, category: parsed.data.category ?? "",eligibleClasses:rules?.eligibleClasses??[],categoryRules:rules?.categoryRules??[] }] : [];
    });
    return { id: row.id, title: row.title, venue: row.venue || row.data?.venue || "",
      session: row.data?.dateLabel || (row.starts_at ? new Date(row.starts_at).toLocaleDateString("en-GB", {timeZone:"Asia/Dhaka"}) : ""), segments };
  });
}
