import "server-only";

import { getSupabasePublicConfig } from "@/lib/supabase/config";
import { mentorSort, type Mentor } from "@/lib/mentors";

export async function getPublishedHomepageMentors(): Promise<Mentor[]> {
  const config = getSupabasePublicConfig();
  if (!config) return [];
  const headers = { apikey: config.publishableKey, Authorization: `Bearer ${config.publishableKey}`, Accept: "application/json" };
  const settingsUrl = new URL(`${config.url.replace(/\/$/, "")}/rest/v1/site_settings`);
  settingsUrl.search = new URLSearchParams({ select: "value", key: "eq.homepage_mentors_enabled", limit: "1" }).toString();
  const settingsResponse = await fetch(settingsUrl, { headers, next: { revalidate: 300, tags: ["settings:homepage_mentors"] } });
  if (!settingsResponse.ok) return [];
  const settings = await settingsResponse.json() as Array<{ value?: { enabled?: boolean } }>;
  if (settings[0]?.value?.enabled !== true) return [];

  const mentorsUrl = new URL(`${config.url.replace(/\/$/, "")}/rest/v1/homepage_mentors`);
  mentorsUrl.search = new URLSearchParams({
    select: "position,name,role_title,quote,portrait_media_id,portrait_url,portrait_x,portrait_y,display_order,status",
    status: "eq.published",
  }).toString();
  const mentorsResponse = await fetch(mentorsUrl, { headers, next: { revalidate: 300, tags: ["content:homepage_mentors"] } });
  if (!mentorsResponse.ok) return [];
  return ((await mentorsResponse.json()) as Mentor[]).toSorted(mentorSort);
}
