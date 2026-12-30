"use server";

import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { parseCaCode, type DeskRecord } from "@/lib/spot-registration";

const request = z.object({
  festival: z.uuid(),
  code: z.string().max(100),
  manual: z.boolean(),
  action: z.enum(["lookup", "confirm"]),
});

export async function deskAction(input: unknown): Promise<{ record: DeskRecord } | { error: string }> {
  await requireRole(["editor", "super_admin"], "/admin/participants");
  const parsed = request.safeParse(input);
  if (!parsed.success) return { error: "Choose a festival and try again." };
  const { festival, code, manual, action } = parsed.data;
  const key = parseCaCode(code, manual);
  if (!key) return { error: "Invalid ID or wrong QR type for this desk." };
  const db = await createSupabaseServerClient();
  const { data, error } = await db.rpc("festival_desk", {
    p_mode: "campus-ambassador",
    p_festival: festival,
    p_token: manual ? null : key,
    p_number: manual ? key : null,
    p_action: action,
    p_method: null,
  });
  if (error) return { error: "Could not verify the desk record. Look it up again before retrying." };
  if (!data) return { error: "No matching record for this festival. Check the ID and desk type." };
  if (data.error === "limited") return { error: "Too many requests. Wait a minute and try again." };
  if (!data.id || !data.status) return { error: "Unable to verify status." };
  return { record: data };
}
