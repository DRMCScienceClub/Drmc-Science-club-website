"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { requireRole } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function setMaintenanceModeAction(enabled: boolean): Promise<{ ok: boolean; message: string }> {
  const identity = await requireRole(["super_admin", "editor"], "/admin/settings/maintenance");
  if (typeof enabled !== "boolean") return { ok: false, message: "Choose whether maintenance mode should be on or off." };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("site_settings").upsert({
    key: "maintenance_mode",
    value: { enabled },
    description: "Temporarily show the public maintenance page.",
    updated_by: identity.id,
  }, { onConflict: "key" });

  if (error) {
    console.error("Maintenance setting update failed.");
    return { ok: false, message: "The maintenance setting could not be saved. Please try again." };
  }

  revalidateTag("settings:maintenance_mode", { expire: 0 });
  revalidatePath("/", "layout");
  revalidatePath("/admin/settings/maintenance");
  return { ok: true, message: enabled ? "Maintenance mode is on. Public pages now show the maintenance notice." : "Maintenance mode is off. Public pages are available again." };
}
