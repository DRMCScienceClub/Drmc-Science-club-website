import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { spotRules, feeLabel, type SpotSegment } from "@/lib/spot-registration";
import { SpotEntry } from "./spot-entry";

export default async function VolunteerForm({
  params,
}: {
  params: Promise<{ slug: string; segmentId: string }>;
}) {
  await requireRole(["editor", "super_admin"], "/admin/participants/spot");
  const { slug, segmentId } = await params;
  const client = await createSupabaseServerClient();
  const { data, error } = await client
    .from("festivals")
    .select("title,data")
    .eq("slug", slug)
    .eq("status", "published")
    .lte("published_at", new Date().toISOString())
    .maybeSingle();
  const segment: SpotSegment | undefined = data?.data?.segments?.find(
    (s: SpotSegment) => s.slug === segmentId,
  );
  const rules = segment && data?.data?.status !== "completed" ? spotRules(segment) : null;
  if (error || !data || !segment || !rules)
    return (
      <main className="mx-auto max-w-xl space-y-4 p-6">
        <p role="alert">
          {error
            ? "Could not load the registration form. Please try again."
            : "Spot registration is unavailable for this segment."}
        </p>
        <Link prefetch={false} href="/admin/participants/spot" className="font-bold underline">
          Return to spot registration
        </Link>
      </main>
    );
  const { fee, ...requirements } = rules;
  return (
    <main className="mx-auto max-w-3xl space-y-4 px-4 py-6 [overflow-wrap:anywhere] sm:px-8">
      <h1 className="text-2xl font-bold">Spot registration</h1>
      <p className="font-bold">
        {data.title} · {segment.title}
      </p>
      <p>
        {feeLabel(fee)}
        {fee > 0 && requirements.team ? " per team" : ""}
      </p>
      <SpotEntry
        key={segmentId}
        form={{
          festival: slug,
          segment: segmentId,
          festivalTitle: data.title,
          segmentTitle: segment.title,
          ...requirements,
          spotFee: fee,
          olympiadEvents: segment.olympiadSection === true ? segment.olympiadEvents : undefined,
        }}
        instructions={segment.instructions}
      />
    </main>
  );
}
