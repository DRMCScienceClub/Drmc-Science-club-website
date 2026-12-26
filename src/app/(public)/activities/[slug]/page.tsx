import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActivityCard } from "@/components/features/activity-card";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { Icon } from "@/components/ui/icon";
import { SectionHeading } from "@/components/ui/section-heading";
import { StatusBadge } from "@/components/ui/status-badge";
import { getActivities, getActivity, getFestival } from "@/lib/content";
import { JsonLd } from "@/components/seo/json-ld";
import { breadcrumbData } from "@/lib/seo";

type ActivityPageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateStaticParams() {
  return (await getActivities()).map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: ActivityPageProps): Promise<Metadata> {
  const { slug } = await params;
  const activity = await getActivity(slug);

  if (!activity) {
    notFound();
  }

  return {
    title: activity.title,
    description: activity.excerpt,
    keywords: activity.tags,
    alternates: { canonical: `/activities/${activity.slug}` },
    openGraph: {
      type: "article",
      locale: "en_BD",
      siteName: "DRMC Science Club",
      title: activity.title,
      description: activity.excerpt,
      url: `/activities/${activity.slug}`,
      images: [
        {
          url: activity.image.src,
          width: activity.image.width,
          height: activity.image.height,
          alt: activity.image.alt,
        },
      ],
    },
    twitter: { card: "summary_large_image", title: activity.title, description: activity.excerpt, images: [activity.image.src] },
  };
}

export default async function ActivityDetailPage({ params }: ActivityPageProps) {
  const { slug } = await params;
  const activity = await getActivity(slug);

  if (!activity) {
    notFound();
  }

  const relatedFestival = activity.relatedFestivalSlug
    ? await getFestival(activity.relatedFestivalSlug)
    : undefined;
  const relatedActivities = (await getActivities())
    .filter((item) => item.slug !== activity.slug)
    .toSorted((a, b) => b.date.localeCompare(a.date))
    .slice(0, 3);

  return (
    <main>
      <JsonLd data={breadcrumbData([{ name: "Home", path: "/" }, { name: "Activities", path: "/activities" }, { name: activity.title, path: `/activities/${activity.slug}` }])} />
      <article>
        <header className="science-grid-dark relative overflow-hidden bg-navy-950 py-12 sm:py-16 lg:py-20">
          <div aria-hidden="true" className="absolute -right-24 -top-24 size-80 rounded-full border border-science-300/15" />
          <div aria-hidden="true" className="absolute right-16 top-12 size-52 rounded-full border border-teal-300/10" />
          <Container className="relative">
            <nav aria-label="Breadcrumb" className="mb-8 flex flex-wrap items-center gap-2 text-sm text-slate-400">
              <Link href="/" className="rounded-sm transition-colors hover:text-white">Home</Link>
              <Icon name="chevron-right" className="size-3.5" />
              <Link href="/activities" className="rounded-sm transition-colors hover:text-white">Activities</Link>
              <Icon name="chevron-right" className="size-3.5" />
              <span aria-current="page" className="max-w-52 truncate text-science-200 sm:max-w-md">{activity.title}</span>
            </nav>

            <div className="grid gap-10 lg:grid-cols-[1fr_.82fr] lg:items-center lg:gap-14">
              <div>
                <div className="flex flex-wrap items-center gap-3">
                  <StatusBadge tone={activity.status === "upcoming" ? "teal" : "slate"}>{activity.status}</StatusBadge>
                  <span className="text-xs font-extrabold uppercase tracking-[0.14em] text-science-200">{activity.category}</span>
                </div>
                <h1 className="mt-6 text-balance font-display text-4xl font-extrabold tracking-[-0.045em] text-white sm:text-5xl lg:text-6xl">
                  {activity.title}
                </h1>
                <p className="mt-5 max-w-2xl text-base leading-8 text-slate-300 sm:text-lg">{activity.excerpt}</p>

                <dl className="mt-8 grid gap-4 sm:grid-cols-2">
                  <div className="flex items-start gap-3 rounded-2xl border border-white/10 bg-white/5 p-4">
                    <Icon name="calendar" className="mt-0.5 size-5 text-teal-300" />
                    <div>
                      <dt className="text-[0.68rem] font-extrabold uppercase tracking-[0.12em] text-slate-500">Date</dt>
                      <dd className="mt-1 text-sm font-semibold text-white"><time dateTime={activity.date}>{activity.dateLabel}</time></dd>
                    </div>
                  </div>
                  <div className="flex items-start gap-3 rounded-2xl border border-white/10 bg-white/5 p-4">
                    <Icon name="location" className="mt-0.5 size-5 text-teal-300" />
                    <div>
                      <dt className="text-[0.68rem] font-extrabold uppercase tracking-[0.12em] text-slate-500">Venue</dt>
                      <dd className="mt-1 text-sm font-semibold text-white">{activity.location}</dd>
                    </div>
                  </div>
                </dl>

                <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                  {activity.status === "upcoming" && activity.registration && (
                    <ButtonLink
                      href={activity.registration.href}
                      external={activity.registration.external}
                      variant="secondary"
                      icon="arrow-right"
                    >
                      {activity.registration.label}
                    </ButtonLink>
                  )}
                  <ButtonLink href="/activities" variant="light" icon="arrow-left" iconPosition="left">
                    All activities
                  </ButtonLink>
                </div>
              </div>

              <figure className="overflow-hidden rounded-[2rem] border border-white/10 bg-navy-900 shadow-2xl shadow-black/25">
                <div className="flex justify-center bg-navy-900">
                  <Image
                    src={activity.image.src}
                    alt={activity.image.alt}
                    width={activity.image.width}
                    height={activity.image.height}
                    preload
                    sizes="(min-width: 1024px) 42vw, 100vw"
                    className="h-auto max-h-[48rem] w-full object-contain"
                  />
                </div>
                <figcaption className="border-t border-white/10 px-5 py-4 text-xs leading-5 text-slate-400">
                  Official programme artwork supplied for this archive record.
                </figcaption>
              </figure>
            </div>
          </Container>
        </header>

        <section aria-labelledby="activity-overview" className="site-surface py-12 sm:py-20 lg:py-24">
          <Container className="grid gap-12 lg:grid-cols-[1fr_340px] lg:gap-16">
            <div>
              <p className="eyebrow">Activity brief</p>
              <h2 id="activity-overview" className="mt-4 font-display text-3xl font-extrabold tracking-[-0.035em] text-navy-950 sm:text-4xl">
                Published programme details
              </h2>
              <div className="rich-text">
                {activity.body.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
              </div>

              <div className="mt-10 rounded-3xl border border-teal-200 bg-teal-50 p-6 sm:p-8">
                <div className="flex items-center gap-3">
                  <span className="inline-flex size-11 items-center justify-center rounded-xl bg-white text-teal-700 shadow-sm">
                    <Icon name={activity.status === "upcoming" ? "target" : "check"} className="size-5" />
                  </span>
                  <div>
                    <p className="text-xs font-extrabold uppercase tracking-[0.13em] text-teal-700">
                      Published activity record
                    </p>
                    <h2 className="mt-1 text-xl font-extrabold text-navy-950">Published details</h2>
                  </div>
                </div>
                <ul className="mt-6 grid gap-3">
                  {activity.highlights.map((highlight) => (
                    <li key={highlight} className="flex gap-3 text-sm leading-6 text-slate-700">
                      <Icon name="check" className="mt-0.5 size-5 text-teal-600" />
                      <span>{highlight}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <aside aria-label="Activity details" className="space-y-5">
              <section className="rounded-3xl border border-surface-border bg-slate-50 p-6">
                <h2 className="text-sm font-extrabold uppercase tracking-[0.12em] text-navy-950">Organized by</h2>
                <ul className="mt-4 space-y-3">
                  {activity.organizers.map((organizer) => (
                    <li key={organizer} className="flex gap-3 text-sm leading-6 text-slate-600">
                      <Icon name="users" className="mt-0.5 size-4 text-science-600" />
                      <span>{organizer}</span>
                    </li>
                  ))}
                </ul>
                {Boolean(activity.organizerContacts?.length) && <div className="mt-5 space-y-3 border-t border-slate-200 pt-5">{activity.organizerContacts?.map((contact, index) => <div key={`${contact.name}-${index}`} className="rounded-xl bg-white p-3 text-sm"><p className="font-extrabold text-navy-950">{contact.name}</p>{contact.role && <p className="mt-1 text-xs font-semibold text-slate-500">{contact.role}</p>}<div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">{contact.email && <a href={`mailto:${contact.email}`} className="font-bold text-science-700 hover:underline">{contact.email}</a>}{contact.phone && <a href={`tel:${contact.phone.replace(/\s/g, "")}`} className="font-bold text-science-700 hover:underline">{contact.phone}</a>}</div></div>)}</div>}
              </section>

              {Boolean(activity.externalLinks?.length) && <section className="surface-card rounded-3xl border border-surface-border p-6 shadow-card"><h2 className="text-sm font-extrabold uppercase tracking-[0.12em] text-navy-950">Related links</h2><div className="mt-4 grid gap-2">{activity.externalLinks?.filter((link) => link.href && link.label).map((link, index) => <ButtonLink key={`${link.href}-${index}`} href={link.href} external={link.external ?? /^https?:\/\//i.test(link.href)} variant="outline" icon="external">{link.label}</ButtonLink>)}</div></section>}

              <section className="surface-card rounded-3xl border border-surface-border p-6 shadow-card">
                <h2 className="text-sm font-extrabold uppercase tracking-[0.12em] text-navy-950">Topics</h2>
                <ul className="mt-4 flex flex-wrap gap-2" aria-label="Activity tags">
                  {activity.tags.map((tag) => (
                    <li key={tag} className="rounded-full border border-science-200 bg-science-50 px-3 py-1.5 text-xs font-bold text-science-700">
                      {tag}
                    </li>
                  ))}
                </ul>
              </section>

              {relatedFestival && (
                <section className="science-grid-dark rounded-3xl bg-navy-900 p-6 text-white">
                  <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-teal-300">Related festival</p>
                  <h2 className="mt-3 font-display text-xl font-extrabold">{relatedFestival.shortTitle}</h2>
                  <p className="mt-2 text-sm leading-6 text-slate-300">{relatedFestival.theme}</p>
                  <Link
                    href={`/festivals/${relatedFestival.slug}`}
                    className="mt-5 inline-flex items-center gap-2 rounded-sm text-sm font-bold text-science-200 transition-colors hover:text-white"
                  >
                    View festival <Icon name="arrow-right" className="size-4" />
                  </Link>
                </section>
              )}
            </aside>
          </Container>
        </section>

        {activity.status === "upcoming" && activity.registration && (
          <section id="register" aria-labelledby="registration-heading" className="border-y border-slate-200 bg-slate-50 py-12 sm:py-16">
            <Container>
              <div className="surface-card grid gap-6 rounded-[2rem] border border-science-300 p-7 shadow-soft sm:p-9 lg:grid-cols-[auto_1fr_auto] lg:items-center lg:gap-8">
                <span className="inline-flex size-14 items-center justify-center rounded-2xl bg-science-50 text-science-700">
                  <Icon name="calendar" className="size-7" />
                </span>
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-science-700">Registration</p>
                  <h2 id="registration-heading" className="mt-2 font-display text-2xl font-extrabold tracking-[-0.025em] text-navy-950">
                    {activity.registration.label}
                  </h2>
                  <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
                    Follow the published registration link for the latest participation instructions.
                  </p>
                </div>
                <ButtonLink
                  href={activity.registration.href}
                  external={activity.registration.external}
                  variant="primary"
                  icon="arrow-right"
                >
                  {activity.registration.label}
                </ButtonLink>
              </div>
            </Container>
          </section>
        )}

        {activity.gallery.length > 0 && (
          <section aria-label="Activity gallery" className="science-grid bg-slate-50 py-12 sm:py-20 lg:py-24">
            <Container>
              <SectionHeading
                eyebrow="Supporting artwork"
                title="More published programme details."
                description="These supplied posters preserve the schedule, category, and participation information associated with this programme."
              />
              <div className="mt-10 grid gap-5 md:grid-cols-2">
                {activity.gallery.map((image, index) => (
                  <figure key={`${image.src}-${index}`} className="surface-card group overflow-hidden rounded-3xl border border-surface-border shadow-card">
                    <div className="flex min-h-64 items-center justify-center overflow-hidden bg-navy-900">
                      <Image
                        src={image.src}
                        alt={image.alt}
                        width={image.width}
                        height={image.height}
                        sizes="(min-width: 768px) 50vw, 100vw"
                        className="h-auto max-h-[56rem] w-full object-contain"
                      />
                    </div>
                    <figcaption className="px-5 py-4 text-sm leading-6 text-slate-600">{image.alt}</figcaption>
                  </figure>
                ))}
              </div>
            </Container>
          </section>
        )}
      </article>

      <section aria-label="More activities" className="site-surface py-12 sm:py-20 lg:py-24">
        <Container>
          <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
            <SectionHeading eyebrow="Keep exploring" title="More club activities" />
            <ButtonLink href="/activities" variant="ghost" className="self-start sm:shrink-0">View the full archive</ButtonLink>
          </div>
          <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {relatedActivities.map((item) => (
              <ActivityCard key={item.slug} activity={item} />
            ))}
          </div>
        </Container>
      </section>
    </main>
  );
}
