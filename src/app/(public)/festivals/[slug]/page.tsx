import { PhonePreview } from "@/components/ui/phone-preview";
import {festivalCaSettings} from "@/lib/campus-ambassador";
import {displayRegistrationFee} from "@/lib/spot-registration";
import {groupResultsByCategory, publishedSegmentResults} from "@/lib/festival-results";
import {FestivalResultDetails} from "@/components/festival-result-details";
import type { Metadata } from "next";
import {registrationRules,segmentDestinationState} from "@/lib/segment-registration";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FestivalCard } from "@/components/features/festival-card";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { SectionHeading } from "@/components/ui/section-heading";
import { StatusBadge } from "@/components/ui/status-badge";
import { getFestival, getFestivals } from "@/lib/content";
import { festivalScheduleHeading } from "@/lib/festival-duration";
import { isIndexableFestivalSlug } from "@/lib/search-index";
import { JsonLd } from "@/components/seo/json-ld";
import { breadcrumbData, validCalendarDate } from "@/lib/seo";
import { siteConfig } from "@/lib/site";
import { FestivalScheduleDay } from "./festival-schedule-day";
import { FestivalGalleryMasonry } from "@/components/festival-gallery-masonry";
import type {
  Festival,
  FestivalOrganization,
  FestivalSegment,
} from "@/types/content";

function segmentCta(festival:Festival,segment:FestivalSegment) {
  const base=`/festivals/${encodeURIComponent(festival.slug)}`;
  const state=segmentDestinationState(festival.registration,segment,festival.status,festival.publicationStatus);
  if(state==="results" && publishedSegmentResults(festival.results,segment).length > 0) return {href:`${base}/results/${encodeURIComponent(segment.slug)}`,label:"Results"};
  return {href:`${base}/register/${encodeURIComponent(segment.slug)}`,label:state==="register"||state==="external"?"Register":state==="not-open"?"Registration opens soon":"View registration status"};
}

type FestivalPageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({
  params,
}: FestivalPageProps): Promise<Metadata> {
  const { slug } = await params;
  const festival = await getFestival(slug);

  if (!festival) {
    return {
      title: "Festival not found",
      description: "The requested DRMC Science Club festival could not be found.",
      robots: { index: false, follow: false },
    };
  }

  return {
    title: festival.shortTitle,
    description: festival.summary,
    keywords: [
      festival.title,
      "DRMC National Science Festival",
      "science festival Bangladesh",
      ...festival.segments.map((segment) => segment.title),
    ],
    alternates: { canonical: `/festivals/${festival.slug}` },
    robots: isIndexableFestivalSlug(festival.slug) ? undefined : { index: false, follow: false },
    openGraph: {
      title: festival.title,
      description: festival.summary,
      url: `/festivals/${festival.slug}`,
      type: "website",
      images: [
        {
          url: festival.coverImage.src,
          width: festival.coverImage.width,
          height: festival.coverImage.height,
          alt: festival.coverImage.alt,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: festival.title,
      description: festival.summary,
      images: [festival.coverImage.src],
    },
  };
}

export default async function FestivalDetailPage({
  params,
}: FestivalPageProps) {
  const { slug } = await params;
  const festival = await getFestival(slug);

  if (!festival) {
    notFound();
  }

  // Keep legacy embedded rows that predate status fields, but never render
  // a result that is explicitly marked as a draft on a public page.
  const publicResults = festival.results.filter(
    (result) => result.status === undefined || result.status === "published",
  );
  const visibleSegments = festival.segments.filter(segment => !segment.olympiadSection || segment.olympiadPublished === true);
  const olympiadSegments = visibleSegments.filter(segment => segment.olympiadSection);
  const ordinarySegments = visibleSegments.filter(segment => !segment.olympiadSection);
  const orderedSegments = [...olympiadSegments, ...ordinarySegments];
  const caSettings=festivalCaSettings(festival.campusAmbassador);

  const usesPublishedProgramme =
    festival.segmentSource === "published-programme";

  const otherEditions = (await getFestivals())
    .filter((edition) => edition.slug !== festival.slug)
    .toSorted(
      (a, b) =>
        Math.abs(a.year - festival.year) - Math.abs(b.year - festival.year) ||
        b.year - a.year,
    )
    .slice(0, 2);

  return (
    <main>
      <JsonLd data={breadcrumbData([
        { name: "Home", path: "/" },
        { name: "Science Festivals", path: "/festivals" },
        { name: festival.title, path: `/festivals/${festival.slug}` },
      ])} />
      {isIndexableFestivalSlug(festival.slug) && validCalendarDate(festival.startDate) && validCalendarDate(festival.endDate) && festival.startDate! <= festival.endDate! &&
        <JsonLd data={{
          "@context": "https://schema.org",
          "@type": "Event",
          name: festival.title,
          description: festival.summary,
          startDate: festival.startDate,
          endDate: festival.endDate,
          eventStatus: "https://schema.org/EventScheduled",
          ...(festival.venue || festival.venueAddress ? {
            location: {
              "@type": "Place",
              name: festival.venue || festival.venueAddress,
              ...(festival.venueAddress ? { address: festival.venueAddress } : {}),
            },
          } : {}),
          image: [new URL(festival.coverImage.src, siteConfig.url).toString()],
          url: new URL(`/festivals/${festival.slug}`, siteConfig.url).toString(),
          organizer: { "@id": `${siteConfig.url}/#organization` },
        }} />}
      <FestivalHero festival={festival} />
      <FestivalSectionNav hasResults={publicResults.length > 0} />

      <section id="overview" className="site-surface py-12 sm:py-24">
        <Container className="max-w-5xl">
          <article>
            <span className="eyebrow">About this edition</span>
            <h2 className="mt-4 text-balance font-display text-3xl font-extrabold tracking-[-0.035em] text-navy-950 sm:text-4xl">
              {festival.recordStatus === "poster-verified"
                ? "A preserved record of this edition."
                : "One theme, many ways to investigate it."}
            </h2>
            <div className="rich-text mt-5">
              {festival.description.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
            </div>
            <dl className="mt-6 grid gap-px overflow-hidden rounded-3xl border border-surface-border bg-slate-200 shadow-card sm:mt-10 sm:grid-cols-2">
              {festival.theme && <div className="bg-slate-50 p-6">
                <dt className="text-xs font-extrabold uppercase tracking-[0.12em] text-slate-500">
                  Festival theme
                </dt>
                <dd className="mt-2 font-semibold leading-6 text-navy-900">
                  {festival.theme}
                </dd>
              </div>}
              {festival.venueAddress && <div className="bg-slate-50 p-6">
                <dt className="text-xs font-extrabold uppercase tracking-[0.12em] text-slate-500">
                  Venue address
                </dt>
                <dd className="mt-2 font-semibold leading-6 text-navy-900">
                  {festival.venueAddress}
                </dd>
              </div>}
            </dl>
          </article>


        </Container>
      </section>

      <section
        id="segments"
        className="science-grid border-y border-slate-200 bg-slate-50 py-12 sm:py-24"
      >
        <Container>
          <SectionHeading
            eyebrow="Festival segments"
            title={
              festival.recordStatus === "poster-verified"
                ? usesPublishedProgramme
                  ? "The complete published programme, preserved."
                  : "Programme categories preserved from the poster."
                : "Choose the format that fits your question."
            }
            description={
              festival.recordStatus === "poster-verified"
                ? usesPublishedProgramme
                  ? `${festival.segments.length} programme ${festival.segments.length === 1 ? "segment is" : "segments are"} listed for this edition.`
                  : "Programme details and eligibility will appear here when they are published."
                : "Each segment tests a different scientific habit—from sustained investigation to fast reasoning and collaborative engineering."
            }
          />
          {visibleSegments.length > 0 ? (
            <PhonePreview count={orderedSegments.length} limit={4} label="segments" segments={orderedSegments.map(({ slug, title }) => ({ slug, title }))}><ol className="mt-6 flex flex-wrap justify-center gap-3 sm:mt-10 sm:gap-5">
              {orderedSegments.map((segment, index) => (
                <li
                  key={segment.slug}
                  id={`segment-${segment.slug}`}
                  className="programme-entry surface-card group flex min-w-0 w-full flex-col rounded-2xl border border-surface-border p-4 shadow-card transition-[border-color,box-shadow,transform] hover:-translate-y-0.5 hover:border-science-400 hover:shadow-soft sm:rounded-3xl sm:p-5 md:w-[calc((100%_-_1.25rem)/2)] xl:w-[calc((100%_-_2.5rem)/3)]"
                >
                  <div className="flex items-center justify-between gap-4">
                    <span className="inline-flex size-9 items-center justify-center rounded-xl bg-science-50 font-display text-xs font-black text-science-700">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <span className="text-right text-[0.68rem] font-extrabold uppercase tracking-[0.12em] text-teal-700">
                      {segment.olympiadSection ? "Olympiads" : segment.category}
                    </span>
                  </div>
                  <h3 className="mt-2 break-words font-display text-lg font-extrabold tracking-[-0.025em] text-navy-950 sm:mt-4 sm:text-xl">
                    {segment.olympiadSection ? segment.olympiadHeading || segment.title : segment.title}
                  </h3>
                  {segment.summary?.trim() && <p className="mt-1 line-clamp-2 break-words text-sm leading-5 text-slate-600 sm:mt-2 sm:leading-6" title={segment.summary}>{segment.summary.trim().split(/\r?\n/)[0]}</p>}
                  {segment.olympiadSection && <p className="mt-2 text-sm text-slate-600">Choose from {(segment.olympiadEvents??[]).filter(event=>event.enabled).length} Olympiads in one registration.</p>}
                  {(segment.eligibility || segment.teamSize || segment.fee || registrationRules(segment)) && (
                    <dl className="mt-3 grid gap-2 border-t border-surface-border pt-3 text-sm sm:mt-4 sm:pt-4">
                      {segment.eligibility && (
                        <div>
                          <dt className="text-xs font-bold uppercase tracking-wider text-slate-500">
                            Eligibility
                          </dt>
                          <dd className="mt-1 line-clamp-2 break-words font-semibold leading-5 text-slate-700" title={segment.eligibility}>
                            {segment.eligibility}
                          </dd>
                        </div>
                      )}
                      {(segment.teamSize || segment.fee) && (
                        <div className="grid grid-cols-2 gap-3">
                          {(registrationRules(segment)||segment.teamSize) && (
                            <div>
                              <dt className="text-xs font-bold uppercase tracking-wider text-slate-500">
                                Entry
                              </dt>
                              <dd className="mt-1 font-semibold text-slate-700">
                                {registrationRules(segment)?.team?`${registrationRules(segment)!.min}–${registrationRules(segment)!.max}`:registrationRules(segment)?"Individual":segment.teamSize}
                              </dd>
                            </div>
                          )}
                          {segment.fee && (
                            <div>
                              <dt className="text-xs font-bold uppercase tracking-wider text-slate-500">
                                Fee
                              </dt>
                              <dd className="mt-1 font-semibold text-slate-700">
                                {displayRegistrationFee(segment.fee)}
                              </dd>
                            </div>
                          )}
                        </div>
                      )}
                    </dl>
                  )}
                  <div className="mt-auto pt-3 sm:pt-5"><ButtonLink className="w-full" href={segmentCta(festival,segment).href}>{segmentCta(festival,segment).label === "View registration status" ? <><span className="max-sm:sr-only">View registration status</span><span aria-hidden="true" className="sm:hidden">Status</span></> : segmentCta(festival,segment).label}</ButtonLink></div>
                </li>
              ))}
            </ol></PhonePreview>
          ) : (
            <div className="mt-10">
              <EmptyState
                title={
                  festival.recordStatus === "poster-verified"
                    ? "Segment list not yet digitised"
                    : "Segment details are being finalised"
                }
                description={
                  festival.recordStatus === "poster-verified"
                    ? "Programme details have not been published for this archive record."
                    : "Competition categories and eligibility will be published after approval."
                }
              />
            </div>
          )}
        </Container>
      </section>

      <section className="site-surface border-b border-surface-border py-8 sm:py-14"><Container><div className="surface-card relative overflow-hidden rounded-3xl border border-surface-border p-5 shadow-card sm:p-8"><div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-20 size-64 rounded-full border border-science-300/30"/><div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><p className="text-xs font-extrabold uppercase tracking-widest text-teal-700">Get involved · {festival.year}</p><h2 className="mt-2 font-display text-2xl font-extrabold text-navy-950 sm:text-3xl">{caSettings.heading}</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">Represent the festival at your institution and help students take part.</p><p className="mt-3 text-sm font-bold text-teal-700">{caSettings.open?"Applications open":"Registration not open yet"}</p></div><Link href={`/festivals/${festival.slug}/campus-ambassador`} className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl bg-science-700 px-5 font-bold text-white transition-colors hover:bg-science-800">{caSettings.open?"Apply to be a CA":"View details"} <span aria-hidden="true" className="ml-2">→</span></Link></div></div></Container></section>

      <section id="schedule" className="site-surface py-12 sm:py-24">
        <Container>
          <div className="grid gap-8 lg:grid-cols-[0.8fr_1.2fr] lg:gap-14">
            <SectionHeading
              eyebrow="Festival schedule"
              title={
                festival.recordStatus === "poster-verified"
                  ? "Detailed timetable not yet digitised."
                  : festivalScheduleHeading(festival.startDate, festival.endDate)
              }
              description={
                festival.recordStatus === "poster-verified"
                  ? "The poster verifies the festival dates, but not a session-by-session schedule."
                  : "Published times are shown in Bangladesh Standard Time and remain subject to official confirmation."
              }
            />
            {festival.schedule.length > 0 ? (
              <div className="grid gap-6">
                {festival.schedule.toSorted((a, b) => a.date.localeCompare(b.date)).map((day, dayIndex) => (
                  <FestivalScheduleDay key={`${day.date}-${dayIndex}`} day={day} dayNumber={dayIndex + 1} />
                ))}
              </div>
            ) : (
              <EmptyState
                title={
                  festival.recordStatus === "poster-verified"
                    ? "Archive schedule unavailable"
                    : "Schedule publication pending"
                }
                description={
                  festival.recordStatus === "poster-verified"
                    ? "A day-by-day programme has not been published for this archive record."
                    : "The full programme will appear here when festival timings are confirmed."
                }
                icon="calendar"
              />
            )}
          </div>
        </Container>
      </section>

      {publicResults.length > 0 && <section
        id="results"
        className="border-y border-slate-200 bg-slate-50 py-12 sm:py-24"
      >
        <Container>
          <SectionHeading
            eyebrow="Results"
            title="Celebrating thoughtful work and strong execution."
            description={festival.resultsNote}
          />
          <div className="mt-10 space-y-8">{Array.from(new Set(publicResults.map(r=>r.segment))).map(title=><section key={title}>
              <h3 className="text-xl font-bold">{title || "Festival results"}</h3>
              {Array.from(groupResultsByCategory(publicResults.filter(r=>r.segment===title))).map(([category,entries])=><div key={category} className="mt-4"><h4 className="font-semibold">{category}</h4><div className="mt-3 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {entries.map((result,index)=><article key={index} className="surface-card min-w-0 break-words rounded-3xl border border-surface-border p-6 shadow-card">
                  <p className="font-bold text-teal-700">{result.isTie?"Tied · ":""}{result.position}</p>
                  <h5 className="text-lg font-bold">{result.recipient}</h5><FestivalResultDetails result={result}/>
                  <p>{[result.institution,result.grade,result.across_categories && result.category].filter(Boolean).join(" · ")}</p>
                </article>)}</div></div>)}</section>)}</div>
        </Container>
      </section>}

      <section
        id="partners"
        className="science-grid relative overflow-hidden border-y border-slate-200 bg-slate-50 py-12 sm:py-24"
      >
        <div
          aria-hidden="true"
          className="absolute -right-24 top-16 size-80 rounded-full bg-teal-200/25 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="absolute -left-24 bottom-20 size-72 rounded-full bg-science-200/20 blur-3xl"
        />
        <Container className="relative">
          <SectionHeading
            eyebrow="Sponsors & partners"
            title="Made possible through shared investment in science."
            description={
              festival.recordStatus === "poster-verified"
                ? "These sponsor and partner acknowledgements are transcribed from the supplied event artwork."
                : "Approved sponsor and partner acknowledgements for this edition are listed below."
            }
          />
          <div className="mt-10">
            <OrganizationGroup
              title="Festival sponsors"
              eyebrow="Principal support"
              description="The organizations presented, powered, and supported this edition at its principal sponsorship tiers."
              organizations={festival.sponsors}
              featured
            />
          </div>
          <div className="mt-12 border-t border-slate-200 pt-10 sm:mt-16 sm:pt-12">
            <OrganizationGroup
              title="Programme partners"
              eyebrow="Across the programme"
              description="Specialist, academic, media, hospitality, and production partners helped bring the wider carnival experience together."
              organizations={festival.partners}
            />
          </div>
        </Container>
      </section>

      <section
        id="gallery"
        className="science-grid-dark bg-navy-950 py-18 text-white sm:py-24"
      >
        <Container>
          <SectionHeading
            eyebrow="Festival gallery"
            title="A closer look at the work behind the programme."
            description={
              festival.recordStatus === "poster-verified"
                ? "The supplied poster anchors this archive entry while approved event photography is catalogued."
                : "Approved, consent-cleared festival photography is collected here."
            }
            inverse
          />
          {festival.gallery.length > 0 ? (
            <>
              <div className="festival-gallery-preview-action-wrap mt-10">
                <FestivalGalleryMasonry
                  images={festival.gallery.slice(0, 12)}
                  posterArtwork={festival.recordStatus === "poster-verified"}
                  preview
                />
                <div className="festival-gallery-preview-action">
                  <ButtonLink
                    href={`/festivals/${encodeURIComponent(festival.slug)}/gallery`}
                    variant="secondary"
                  >
                    Show more
                  </ButtonLink>
                </div>
              </div>
            </>
          ) : (
            <div className="mt-10">
              <EmptyState
                title="Gallery coming soon"
                description="Approved festival photographs will be published here."
              />
            </div>
          )}
        </Container>
      </section>

      <section id="resources" className="site-surface py-12 sm:py-24">
        <Container>
          <div className="grid overflow-hidden rounded-[2rem] border border-surface-border bg-slate-50 shadow-soft lg:grid-cols-[0.92fr_1.08fr]">
            <div className="p-7 sm:p-10 lg:p-12">
              <span className="eyebrow">Festival resources</span>
              <h2 className="mt-4 text-balance font-display text-3xl font-extrabold tracking-[-0.035em] text-navy-950 sm:text-4xl">
                Keep the rules close at hand.
              </h2>
              <p className="mt-4 leading-7 text-slate-600">
                {festival.recordStatus === "poster-verified"
                  ? "A verified brochure or rulebook was not supplied with this archive record. Approved historical files can be attached here later."
                  : festival.brochure || festival.rulebook
                    ? "Published festival documents are available below."
                    : "Festival documents will appear here when published."}
              </p>
            </div>
            <div className="grid gap-4 border-t border-slate-200 bg-white p-7 sm:grid-cols-2 sm:p-10 lg:border-l lg:border-t-0">
              {festival.brochure && (
                <ResourceLink
                  href={festival.brochure.href}
                  label={festival.brochure.label}
                  type="Festival overview"
                />
              )}
              {festival.rulebook && (
                <ResourceLink
                  href={festival.rulebook.href}
                  label={festival.rulebook.label}
                  type="Rules & eligibility"
                />
              )}
              {!festival.brochure && !festival.rulebook && (
                <div className="sm:col-span-2">
                  <EmptyState
                    title={
                      festival.recordStatus === "poster-verified"
                        ? "Archive documents unavailable"
                        : "Resources are being prepared"
                    }
                    description={
                      festival.recordStatus === "poster-verified"
                        ? "No verified brochure or rulebook accompanied the supplied poster."
                        : "Approved festival documents will be published here."
                    }
                    icon="book"
                  />
                </div>
              )}
            </div>
          </div>
        </Container>
      </section>

      {otherEditions.length > 0 && (
        <section className="border-t border-slate-200 bg-slate-50 py-12 sm:py-24">
          <Container>
            <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
              <SectionHeading
                eyebrow="Continue exploring"
                title="More festival editions"
                description="Compare themes, programmes, and outcomes across the archive."
              />
              <ButtonLink
                href="/festivals"
                variant="outline"
                className="self-start sm:shrink-0"
              >
                Full archive
              </ButtonLink>
            </div>
            <div className="mt-10 grid gap-6 lg:grid-cols-2">
              {otherEditions.map((edition) => (
                <FestivalCard
                  key={edition.slug}
                  festival={edition}
                  compact
                />
              ))}
            </div>
          </Container>
        </section>
      )}
    </main>
  );
}

function FestivalHero({ festival }: { festival: Festival }) {
  // Keep the frame tied to the cover's intrinsic ratio. A fixed 4:3 box
  // letterboxed wide festival posters with visible dark bands.
  const coverWidth = festival.coverImage.width > 0 ? festival.coverImage.width : 1600;
  const coverHeight = festival.coverImage.height > 0 ? festival.coverImage.height : 900;

  return (
    <section className="science-grid-dark relative overflow-hidden bg-navy-950 text-white">
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[radial-gradient(circle_at_82%_30%,rgba(35,135,242,0.19),transparent_33%),radial-gradient(circle_at_12%_85%,rgba(25,166,154,0.12),transparent_27%)]"
      />
      <Container className="relative py-12 sm:py-16 lg:py-20">
        <nav
          aria-label="Breadcrumb"
          className="flex flex-wrap items-center gap-2 text-sm text-slate-400"
        >
          <Link
            href="/"
            className="rounded-sm transition-colors hover:text-white"
          >
            Home
          </Link>
          <Icon name="chevron-right" className="size-3.5" />
          <Link
            href="/festivals"
            className="rounded-sm transition-colors hover:text-white"
          >
            Festivals
          </Link>
          <Icon name="chevron-right" className="size-3.5" />
          <span aria-current="page" className="text-science-200">
            {festival.year}
          </span>
        </nav>

        <div className="mt-7 grid items-center gap-7 sm:mt-10 sm:gap-12 lg:grid-cols-[1.02fr_0.98fr] lg:gap-16">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <StatusBadge tone={festival.status === "upcoming" ? "teal" : "slate"}>
                {festival.status}
              </StatusBadge>
              <span className="text-xs font-extrabold uppercase tracking-[0.14em] text-science-200">
                {festival.edition} · {festival.year}
              </span>
            </div>
            <h1 className="mt-6 text-balance font-display text-4xl font-black leading-[1.05] tracking-[-0.05em] sm:text-5xl lg:text-6xl">
              {festival.title}
            </h1>
            {festival.theme && <p className="mt-4 max-w-2xl text-lg font-bold leading-7 text-teal-300 sm:mt-5">
              {festival.theme}
            </p>}
            <p className="mt-5 max-w-2xl leading-8 text-slate-300">
              {festival.summary}
            </p>

            <dl className="mt-6 grid gap-4 border-y border-white/10 py-4 sm:mt-8 sm:grid-cols-2 sm:py-6">
              <div className="flex items-start gap-3">
                <Icon name="calendar" className="mt-0.5 text-science-300" />
                <div>
                  <dt className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Festival dates
                  </dt>
                  <dd className="mt-1 font-semibold text-white">
                    {festival.dateLabel}
                  </dd>
                </div>
              </div>
              {festival.venue && <div className="flex items-start gap-3">
                <Icon name="location" className="mt-0.5 text-science-300" />
                <div>
                  <dt className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Venue
                  </dt>
                  <dd className="mt-1 font-semibold text-white">
                    {festival.venue}
                  </dd>
                </div>
              </div>}
            </dl>

            <div className="mt-6 flex flex-col gap-3 sm:mt-8 sm:flex-row">
              <ButtonLink href="#segments" variant="secondary">
                Explore segments
              </ButtonLink>
              <ButtonLink href="/festival-registration" variant="light">
                Find my registration
              </ButtonLink>
              {festival.schedule.length > 0 ? (
                <ButtonLink href="#schedule" variant="light" icon="calendar">
                  View schedule
                </ButtonLink>
              ) : (
                <ButtonLink href="#partners" variant="light">
                  Sponsors & partners
                </ButtonLink>
              )}
            </div>
          </div>

          <figure className="relative mx-auto w-full max-w-xl">
            <div
              aria-hidden="true"
              className="absolute -inset-4 rotate-2 rounded-[2.25rem] border border-science-300/15 bg-white/[0.025]"
            />
            <div
              className="relative overflow-hidden rounded-[2rem] border border-white/10 bg-navy-900 shadow-2xl shadow-black/30"
            >
              <Image
                src={festival.coverImage.src}
                alt={festival.coverImage.alt}
                width={coverWidth}
                height={coverHeight}
                preload
                sizes="(min-width: 1024px) 48vw, 100vw"
                className="block h-auto w-full rounded-[inherit]"
              />
            </div>
            <figcaption className="mt-4 text-center text-xs font-semibold uppercase tracking-[0.12em] text-science-100">
              {festival.recordStatus === "poster-verified" ? "Festival cover image" : "Festival cover artwork"}
            </figcaption>
          </figure>
        </div>
      </Container>
    </section>
  );
}

function FestivalSectionNav({hasResults}:{hasResults:boolean}) {
  const links = [
    ["Overview", "#overview"],
    ["Segments", "#segments"],
    ["Schedule", "#schedule"],
    ["Partners", "#partners"],
    ["Gallery", "#gallery"],
    ["Resources", "#resources"],
  ] as const;
  const visibleLinks = hasResults ? [...links.slice(0, 3), ["Results", "#results"] as const, ...links.slice(3)] : links;

  return (
    <div className="border-b border-slate-200 bg-white">
      <nav aria-label="Festival page sections">
        <Container>
          <ul className="flex snap-x gap-7 overflow-x-auto py-4 text-sm font-bold text-slate-600 [scrollbar-width:none]">
          {visibleLinks.map(([label, href]) => (
              <li key={href} className="shrink-0 snap-start">
                <a
                  href={href}
                  className="rounded-sm transition-colors hover:text-science-700"
                >
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </Container>
      </nav>
    </div>
  );
}

function OrganizationGroup({
  title,
  eyebrow,
  description,
  organizations,
  featured = false,
}: {
  title: string;
  eyebrow: string;
  description: string;
  organizations: FestivalOrganization[];
  featured?: boolean;
}) {
  return (
    <section
      className={
        featured
          ? "science-grid-dark overflow-hidden rounded-[2rem] border border-navy-700 bg-navy-950 p-5 shadow-soft sm:p-7 lg:p-8"
          : undefined
      }
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-2xl">
          <p
            className={`text-[0.7rem] font-extrabold uppercase tracking-[0.14em] ${featured ? "text-teal-300" : "text-science-700"}`}
          >
            {eyebrow}
          </p>
          <h3
            className={`mt-2 font-display text-2xl font-extrabold tracking-[-0.03em] sm:text-3xl ${featured ? "text-white" : "text-navy-950"}`}
          >
            {title}
          </h3>
          <p
            className={`mt-2 text-sm leading-6 ${featured ? "text-slate-300" : "text-slate-600"}`}
          >
            {description}
          </p>
        </div>
        <span
          className={`w-fit shrink-0 rounded-full px-3 py-1.5 text-[0.68rem] font-extrabold uppercase tracking-[0.11em] ${featured ? "border border-white/10 bg-white/10 text-teal-300" : "border border-science-200 bg-science-50 text-science-700"}`}
        >
          {organizations.length} {organizations.length === 1 ? "organization" : "organizations"}
        </span>
      </div>

      {organizations.length > 0 ? (
        <PhonePreview count={organizations.length} limit={6} label="organizations"><ul
          className={`festival-organizations mt-6 grid gap-5 ${featured ? (organizations.length === 2 ? "mx-auto max-w-4xl md:grid-cols-2" : "md:grid-cols-3") : "sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"}`}
        >
          {organizations.map((organization) => (
            <li
              key={`${organization.name}-${organization.role}`}
              className={`group overflow-hidden rounded-3xl border shadow-card ${featured ? "border-white/10 bg-navy-900" : "border-surface-border bg-white"}`}
            >
              <div
                className={`relative flex items-center justify-center overflow-hidden ${organization.logo ? "" : "aspect-[5/4]"} ${featured ? "bg-navy-900" : "bg-navy-950"}`}
                style={
                  organization.logo
                    ? {
                        aspectRatio: `${organization.logo.width} / ${organization.logo.height}`,
                      }
                    : undefined
                }
              >
                {organization.logo ? (
                  <Image
                    src={organization.logo.src}
                    alt={organization.logo.alt}
                    fill
                    sizes={
                      featured
                        ? "(min-width: 1024px) 30vw, (min-width: 768px) 32vw, 100vw"
                        : "(min-width: 1280px) 22vw, (min-width: 1024px) 30vw, (min-width: 640px) 46vw, 100vw"
                    }
                    className="object-cover transition-transform duration-500 group-hover:scale-[1.02]"
                  />
                ) : (
                  <div className="flex size-full items-center justify-center bg-gradient-to-br from-navy-900 via-navy-950 to-navy-800">
                    <span className="font-display text-5xl font-black tracking-[-0.08em] text-teal-300">
                      {organization.name.slice(0, 2).toUpperCase()}
                    </span>
                  </div>
                )}
                <div className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-white/10" />
              </div>
              <div className="p-4 sm:p-5">
                <p
                  className={`text-[0.65rem] font-extrabold uppercase tracking-[0.12em] ${featured ? "text-teal-300" : "text-science-700"}`}
                >
                  {organization.role}
                </p>
                <h4
                  className={`mt-1.5 font-display text-lg font-extrabold leading-6 tracking-[-0.02em] ${featured ? "text-white" : "text-navy-950"}`}
                >
                  {organization.name}
                </h4>
              </div>
            </li>
          ))}
        </ul></PhonePreview>
      ) : (
        <p className="mt-4 rounded-2xl border border-dashed border-slate-300 p-6 text-sm text-slate-500">
          Acknowledgements will be added after confirmation.
        </p>
      )}
    </section>
  );
}

function ResourceLink({
  href,
  label,
  type,
}: {
  href: string;
  label: string;
  type: string;
}) {
  return (
    <a
      href={href}
      download
      className="group flex min-h-48 flex-col justify-between rounded-3xl border border-surface-border bg-slate-50 p-6 shadow-card transition-colors hover:border-science-400 hover:bg-science-50"
    >
      <span className="inline-flex size-11 items-center justify-center rounded-xl bg-white text-science-700 shadow-sm">
        <Icon name="download" />
      </span>
      <span className="mt-8">
        <span className="block text-xs font-extrabold uppercase tracking-[0.12em] text-teal-700">
          {type} · PDF
        </span>
        <span className="mt-2 block font-bold leading-6 text-navy-950 group-hover:text-science-700">
          {label}
        </span>
      </span>
    </a>
  );
}
