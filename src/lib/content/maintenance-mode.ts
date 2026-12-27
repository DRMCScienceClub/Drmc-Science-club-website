import "server-only";

import { getSupabasePublicConfig } from "@/lib/supabase/config";

type MaintenanceSettingRow = { value?: unknown };

export function parseMaintenanceEnabled(rows: unknown): boolean {
  if (!Array.isArray(rows) || rows.length === 0) return false;
  const value = (rows[0] as MaintenanceSettingRow | null)?.value;
  return typeof value === "object" && value !== null && "enabled" in value
    && (value as { enabled?: unknown }).enabled === true;
}

/**
 * Fail open for public availability: a missing/misconfigured setting must
 * never hide the admin login or make the public site inaccessible.
 */
export async function isMaintenanceModeEnabled(): Promise<boolean> {
  const config = getSupabasePublicConfig();
  if (!config) return false;

  try {
    const search = new URLSearchParams({ select: "value", key: "eq.maintenance_mode", limit: "1" });
    const response = await fetch(`${config.url.replace(/\/$/, "")}/rest/v1/site_settings?${search}`, {
      headers: {
        apikey: config.publishableKey,
        Authorization: `Bearer ${config.publishableKey}`,
        Accept: "application/json",
      },
      next: { revalidate: 30, tags: ["settings:maintenance_mode"] },
    });
    if (!response.ok) {
      console.error("Maintenance setting unavailable; serving public pages normally.");
      return false;
    }
    return parseMaintenanceEnabled(await response.json());
  } catch {
    console.error("Maintenance setting unavailable; serving public pages normally.");
    return false;
  }
}
