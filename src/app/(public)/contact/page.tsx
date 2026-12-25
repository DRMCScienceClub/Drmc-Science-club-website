import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { Icon } from "@/components/ui/icon";
import { PageHero } from "@/components/ui/page-hero";
import { ContactSubmissionForm } from "@/app/(public)/_components/public-submission-form";
import { getPublicContactSettings } from "@/lib/content";
import { JoinClubSection } from "@/components/features/join-club-section";
import { addressMapLink, googleMapsPlaceIdsMatch, parseGoogleMapsEmbedUrl, parseGoogleMapsLocation } from "@/lib/content/contact-map";
import { publicPhoneList } from "@/lib/content/contact-phone-list";

export const metadata: Metadata = {
  title: "Contact",
  description: "Contact DRMC Science Club at Dhaka Residential Model College for programmes, festival participation, publications, and official enquiries.",
  alternates: { canonical: "/contact" },
  openGraph: { url: "/contact" },
};

export default async function ContactPage() {
  const contactDetails = await getPublicContactSettings();
  const configuredMap = parseGoogleMapsLocation(contactDetails.mapUrl);
  const mapEmbedUrl = configuredMap && googleMapsPlaceIdsMatch(contactDetails.mapUrl, contactDetails.mapEmbedUrl) !== false
    ? parseGoogleMapsEmbedUrl(contactDetails.mapEmbedUrl)
    : null;
  const mapLink = configuredMap?.link ?? addressMapLink(contactDetails.addressLines);
  const phones = publicPhoneList(contactDetails.rolePhones);
  return (
    <main>
      <PageHero eyebrow="Contact" title="Let’s talk science." description="Reach the club for festival coordination, institutional invitations, publication questions, or information about student programmes." icon="mail" />

      <section className="site-surface py-12 sm:py-20">
        <Container>
          <div className="grid gap-5 lg:grid-cols-3">
            <a href={`mailto:${contactDetails.email}`} className="surface-card group min-w-0 rounded-3xl border border-surface-border p-6 shadow-card transition-transform hover:-translate-y-0.5">
              <span className="inline-flex size-11 items-center justify-center rounded-xl bg-science-50 text-science-700"><Icon name="mail" /></span>
              <p className="mt-5 text-xs font-extrabold uppercase tracking-[0.13em] text-slate-500">Email</p>
              <p className="mt-2 break-words font-display text-lg font-extrabold text-navy-950 group-hover:text-science-700">{contactDetails.email}</p>
              <p className="mt-3 text-sm leading-6 text-slate-600">Best for official and programme enquiries</p>
            </a>
            <article className="surface-card min-w-0 rounded-3xl border border-surface-border p-6 shadow-card">
              <span className="inline-flex size-11 items-center justify-center rounded-xl bg-science-50 text-science-700"><Icon name="phone" /></span>
              <h2 className="mt-5 text-xs font-extrabold uppercase tracking-[0.13em] text-slate-500">Telephone</h2>
              {phones.length ? <ul className="mt-3 space-y-3">
                {phones.map((item) => <li key={item.label} className="min-w-0 border-t border-surface-border pt-3 first:border-0 first:pt-0">
                  <span className="block text-sm font-semibold text-slate-600">{item.label}</span>
                  <a href={item.href} aria-label={`Call ${item.label} at ${item.display}`} className="mt-1 inline-flex min-h-9 max-w-full items-center break-all font-display text-lg font-extrabold text-science-700 underline decoration-science-300 underline-offset-4 hover:text-science-800 focus-visible:rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-science-600">{item.display}</a>
                </li>)}
              </ul> : <p className="mt-3 text-sm leading-6 text-slate-600">No public phone number is available. Please email the club.</p>}
            </article>
            <a href="#visit" className="surface-card group min-w-0 rounded-3xl border border-surface-border p-6 shadow-card transition-transform hover:-translate-y-0.5">
              <span className="inline-flex size-11 items-center justify-center rounded-xl bg-science-50 text-science-700"><Icon name="clock" /></span>
              <p className="mt-5 text-xs font-extrabold uppercase tracking-[0.13em] text-slate-500">Office hours</p>
              <p className="mt-2 break-words font-display text-lg font-extrabold text-navy-950 group-hover:text-science-700">{contactDetails.officeHours}</p>
              <p className="mt-3 text-sm leading-6 text-slate-600">Hours may vary during holidays and examinations</p>
            </a>
          </div>
        </Container>
      </section>

      <section className="science-grid border-y border-slate-200 bg-slate-50 py-12 sm:py-20">
        <Container className="grid gap-8 lg:grid-cols-[.72fr_1.28fr] lg:items-start">
          <div className="lg:sticky lg:top-28">
            <span className="eyebrow">Send an enquiry</span>
            <h2 className="mt-4 text-balance font-display text-3xl font-extrabold tracking-tight text-navy-950 sm:text-4xl">Write to the club securely.</h2>
            <p className="mt-5 leading-7 text-slate-600">Include the relevant programme, institution, contact person, and deadline where applicable. An authorised administrator will review your message.</p>
            <div className="mt-6 rounded-2xl border border-science-200 bg-science-50 p-5"><p className="flex items-center gap-2 font-extrabold text-navy-950"><Icon name="shield" className="text-science-700" />Private by design</p><p className="mt-2 text-sm leading-6 text-slate-600">Submissions are not published and cannot be read by public visitors.</p></div>
          </div>
          <div className="surface-card rounded-[2rem] border border-surface-border p-6 shadow-card sm:p-8">
            <ContactSubmissionForm />
          </div>
        </Container>
      </section>

      <JoinClubSection showOnlineForm={false} />

      <section id="visit" className="home-grid-band science-grid py-12 sm:py-20">
        <Container className="grid gap-8 lg:grid-cols-[1.05fr_.95fr]">
          <div className="relative min-h-0 overflow-hidden rounded-[2rem] bg-navy-950 p-5 text-white shadow-soft sm:min-h-[390px] sm:p-10">
            <div aria-hidden="true" className="contact-visit-shade absolute inset-0" />
            <div aria-hidden="true" className="absolute -right-20 -top-20 size-72 rounded-full border border-science-300/15" />
            <div aria-hidden="true" className="absolute bottom-16 right-16 size-4 rounded-full bg-teal-300 shadow-[0_0_32px_rgba(112,222,207,.8)]" />
            <div aria-hidden="true" className="absolute bottom-12 right-12 h-px w-48 -rotate-12 bg-gradient-to-r from-transparent via-science-300/50 to-transparent" />
            <div className="relative flex h-full flex-col">
              <div>
                <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-teal-400 text-navy-950"><Icon name="location" /></span>
                <p className="mt-6 text-xs font-extrabold uppercase tracking-[0.14em] text-teal-300">Visit the club</p>
                <h2 className="mt-3 font-display text-3xl font-extrabold tracking-tight">{contactDetails.clubName}</h2>
              </div>
              <address className="mt-6 max-w-md not-italic text-base leading-7 text-slate-300 sm:mt-10 sm:leading-8">
                {contactDetails.addressLines.map((line) => <span key={line} className="block">{line}</span>)}
              </address>
              {mapEmbedUrl && <div className="mt-7 overflow-hidden rounded-2xl border border-white/20 bg-slate-100 shadow-lg">
                <iframe title={`Map showing ${contactDetails.clubName} at ${contactDetails.addressLines.join(", ")}`} src={mapEmbedUrl} loading="lazy" referrerPolicy="no-referrer-when-downgrade" className="block h-52 w-full border-0 pointer-events-none sm:h-64 sm:pointer-events-auto" />
              </div>}
              <ButtonLink href={mapLink} external variant="light" icon="external" className="mt-7 self-start">Open in Google Maps</ButtonLink>
            </div>
          </div>

          <div className="surface-card rounded-[2rem] border border-surface-border p-7 shadow-card sm:p-10">
            <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-science-700">Before you write</p>
            <h2 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-navy-950">Help us route your enquiry.</h2>
            <p className="mt-4 leading-7 text-slate-600">For a faster response, include the event or programme name, your institution, a contact person, and any relevant deadline in the subject line.</p>
            <ul className="mt-7 grid gap-4">
              {["Festival participation and segment queries", "Institutional invitations and partnerships", "Magazine, archive, and media requests", "DRMC student membership information"].map((item) => (
                <li key={item} className="flex items-start gap-3 text-sm font-semibold text-slate-700"><span className="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-teal-100 text-teal-700"><Icon name="check" className="size-3" /></span>{item}</li>
              ))}
            </ul>
            <ButtonLink href={`mailto:${contactDetails.email}?subject=DRMC%20Science%20Club%20enquiry`} icon="mail" className="mt-8">Compose an email</ButtonLink>
            <p className="mt-4 text-xs leading-5 text-slate-500">For sensitive or formal documents, contact the club before attaching or sharing private information.</p>
          </div>
        </Container>
      </section>

      <section className="site-surface py-12 sm:py-14">
        <Container className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div><p className="text-xs font-extrabold uppercase tracking-[0.14em] text-science-700">Social channels</p><h2 className="mt-2 text-2xl font-extrabold text-navy-950">Updates, photographs, and announcements.</h2></div>
          <div className="flex flex-wrap gap-3">
            {contactDetails.socialLinks.map((social) => <ButtonLink key={social.platform} href={social.href} external variant="outline" icon={social.platform === "Facebook" ? "facebook" : "instagram"} iconPosition="left">{social.platform}</ButtonLink>)}
          </div>
        </Container>
      </section>
    </main>
  );
}
