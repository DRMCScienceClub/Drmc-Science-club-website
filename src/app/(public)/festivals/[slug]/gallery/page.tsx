import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FestivalGalleryMasonry } from "@/components/festival-gallery-masonry";
import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/empty-state";
import { isIndexableFestivalSlug } from "@/lib/search-index";
import { getFestival, getFestivals } from "@/lib/content";

type Props = { params: Promise<{ slug: string }> };

export async function generateStaticParams() {
  return (await getFestivals()).map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const festival = await getFestival(slug);
  if (!festival) {
    return {
      title: "Festival gallery unavailable",
      robots: { index: false, follow: false },
    };
  }

  const path = `/festivals/${encodeURIComponent(festival.slug)}/gallery`;
  return {
    title: `${festival.shortTitle} Gallery`,
    description: `Photos and highlights from ${festival.title}, hosted by DRMC Science Club.`,
    alternates: { canonical: path },
    openGraph: {
      title: `${festival.title} Gallery`,
      description: `Explore the festival gallery for ${festival.title}.`,
      url: path,
      images: [festival.coverImage.src],
    },
    robots: isIndexableFestivalSlug(festival.slug)
      ? undefined
      : { index: false, follow: false },
  };
}

export default async function FestivalGalleryPage({ params }: Props) {
  const { slug } = await params;
  const festival = await getFestival(slug);
  if (!festival) notFound();

  return (
    <main className="science-grid-dark min-h-screen bg-navy-950 py-10 text-white sm:py-16 lg:py-20">
      <Container>
        <Link
          href={`/festivals/${encodeURIComponent(festival.slug)}#gallery`}
          className="inline-flex min-h-11 items-center rounded-lg font-bold text-teal-200 underline decoration-teal-400/60 underline-offset-4 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-300"
        >
          Back to festival
        </Link>

        <header className="mt-7 max-w-3xl">
          <p className="eyebrow text-teal-200">Festival gallery</p>
          <h1 className="mt-3 font-display text-3xl font-extrabold tracking-tight sm:text-5xl">
            {festival.title}
          </h1>
          <p className="mt-3 text-lg text-slate-300">
            {festival.dateLabel || `${festival.year} festival`} · {festival.gallery.length}{" "}
            {festival.gallery.length === 1 ? "photo" : "photos"}
          </p>
        </header>

        {festival.gallery.length ? (
          <section aria-label={`${festival.title} photos`} className="mt-8 sm:mt-12">
            <FestivalGalleryMasonry
              images={festival.gallery}
              posterArtwork={festival.recordStatus === "poster-verified"}
            />
          </section>
        ) : (
          <div className="mt-10 max-w-2xl">
            <EmptyState
              title="No gallery photos yet"
              description="Approved festival photographs will appear here when they are added."
            />
          </div>
        )}
      </Container>
    </main>
  );
}
