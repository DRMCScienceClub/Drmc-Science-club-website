import { AdminPageHeader } from "@/app/admin/_components/admin-page-header";
import { AdminShell } from "@/app/admin/_components/admin-shell";
import { NotAuthorized } from "@/app/admin/_components/not-authorized";
import { MentorSettingsForm } from "@/app/admin/settings/mentors/mentor-settings-form";
import { requireAdmin } from "@/lib/auth";
import { listPublishedMediaChoices } from "@/lib/cms/admin-repository";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { mentorPositions, type Mentor } from "@/lib/mentors";

export const dynamic = "force-dynamic";

export default async function HomepageMentorsAdminPage() {
  const identity = await requireAdmin("/admin/settings/mentors");
  if (identity.role === "contributor") return <AdminShell identity={identity} active="mentors"><NotAuthorized /></AdminShell>;
  const supabase = await createSupabaseServerClient();
  const [settingsResult, mentorsResult, media] = await Promise.all([
    supabase.from("site_settings").select("value").eq("key", "homepage_mentors_enabled").maybeSingle(),
    supabase.from("homepage_mentors").select("position,name,role_title,quote,portrait_media_id,portrait_url,portrait_x,portrait_y,display_order,status"),
    listPublishedMediaChoices(),
  ]);
  if (settingsResult.error || mentorsResult.error) throw new Error(`Homepage mentors could not be loaded: ${settingsResult.error?.message ?? mentorsResult.error?.message}`);
  const rows = (mentorsResult.data ?? []) as Mentor[];
  const mentors = mentorPositions.map((position, index) => rows.find((row) => row.position === position) ?? {
    position, name: "", role_title: "", quote: "", portrait_media_id: null, portrait_url: null,
    portrait_x: 50, portrait_y: 35, display_order: index + 1, status: "draft" as const,
  });
  const stagedIds = mentors.filter((mentor) => mentor.portrait_media_id && !mentor.portrait_url).map((mentor) => mentor.portrait_media_id!);
  if (stagedIds.length) {
    const { data: stagedAssets } = await supabase.from("media_assets").select("id,bucket,object_path,public_url").in("id", stagedIds);
    await Promise.all(mentors.map(async (mentor) => {
      const asset = stagedAssets?.find((item) => item.id === mentor.portrait_media_id);
      if (asset?.bucket === "cms-public") { mentor.portrait_url = asset.public_url; return; }
      if (asset?.bucket !== "cms-staging") return;
      const { data } = await supabase.storage.from("cms-staging").createSignedUrl(asset.object_path, 3600);
      mentor.portrait_url = data?.signedUrl ?? null;
    }));
  }
  const enabled = (settingsResult.data?.value as { enabled?: boolean } | null)?.enabled === true;
  return (
    <AdminShell identity={identity} active="mentors">
      <div className="mx-auto max-w-[1380px]">
        <AdminPageHeader eyebrow="Homepage" title="Homepage Mentors" description="Manage the Principal, Chief Club Moderator, and Club Moderator cards. Published entries appear only while the section is enabled." />
        <MentorSettingsForm initialMentors={mentors} initialEnabled={enabled} media={media.filter((asset) => asset.mime_type.startsWith("image/"))} />
      </div>
    </AdminShell>
  );
}
