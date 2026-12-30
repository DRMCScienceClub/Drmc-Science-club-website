import { z } from "zod";
import Link from "next/link";
import Image from "next/image";
import { requireRole } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { feeLabel, spotRules, spotUrl, type SpotSegment } from "@/lib/spot-registration";
import { ClubQrCode } from "@/components/features/club-qr-code";
import { Print } from "./print";

export default async function PrintSpot({ searchParams }: { searchParams: Promise<{ festival?: string }> }) {
  await requireRole(["editor", "super_admin"], "/admin/participants/spot");
  const { festival } = await searchParams;
  if (!z.uuid().safeParse(festival).success)
    return (
      <main className="p-6">
        <Link href="/admin/participants/spot" className="underline">
          Choose a festival at the registration desk
        </Link>
      </main>
    );
  const db = await createSupabaseServerClient();
  const { data, error } = await db
    .from("festivals")
    .select("title,slug,data")
    .eq("id", festival)
    .eq("status", "published")
    .lte("published_at", new Date().toISOString())
    .maybeSingle();
  if (error) throw new Error("Could not load the festival.");
  const segments: SpotSegment[] = data?.data?.status === "completed" ? [] : (data?.data?.segments ?? []);
  const cards = segments.flatMap((segment) => {
    const rules = spotRules(segment);
    return rules && segment.slug
      ? [{ title: segment.title, fee: rules.fee, url: spotUrl(data!.slug, segment.slug) }]
      : [];
  });
  return (
    <main className="mx-auto max-w-5xl p-4 print:p-0">
      <div className="mb-5 space-y-4 print:hidden">
        <Link className="font-bold underline" href="/admin/participants/spot">
          Back to desk
        </Link>
        <h1 className="text-2xl font-bold">Segment QR print preview</h1>
        {cards.length ? (
          <Print />
        ) : (
          <p>
            No eligible QR codes. Choose an upcoming or ongoing published festival and enable spot
            registration in its segment settings.
          </p>
        )}
      </div>
      {Array.from({ length: Math.ceil(cards.length / 4) }, (_, i) => (
        <section className="qr-sheet" key={i}>
          {cards.slice(i * 4, i * 4 + 4).map((card) => (
            <article className="qr-ticket" key={card.url}>
              <div>
                <Image
                  loading="eager"
                  unoptimized
                  src="/images/brand/drmc-science-club-logo.png"
                  alt=""
                  width={44}
                  height={32}
                />{" "}
                DRMC Science Club
              </div>
              <p>{data!.title}</p>
              <h2>{card.title}</h2>
              <ClubQrCode value={card.url} label={"Volunteer registration for " + card.title} />
              <strong>{feeLabel(card.fee)}</strong>
              <p>Scan using the authorized admin registration scanner.</p>
            </article>
          ))}
        </section>
      ))}
    </main>
  );
}
