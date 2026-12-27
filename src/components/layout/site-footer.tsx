import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { Container } from "@/components/ui/container";
import { Icon } from "@/components/ui/icon";
import { footerNavigation, siteConfig } from "@/lib/site";
import { getPublicContactSettings } from "@/lib/content";

export async function SiteFooter() {
  const contact = await getPublicContactSettings();
  const facebook = contact.socialLinks.find((item) => item.platform === "Facebook");
  const instagram = contact.socialLinks.find((item) => item.platform === "Instagram");
  return (
    <footer className="dark-canvas text-white">
      <Container className="py-10 sm:py-16">
        <div className="grid gap-8 border-b border-white/10 pb-10 sm:grid-cols-2 sm:gap-12 sm:pb-12 lg:grid-cols-[1.35fr_.7fr_.7fr_1fr]">
          <div className="max-w-sm">
            <Logo inverse />
            <p className="mt-5 text-sm leading-7 text-slate-300">{siteConfig.description}</p>
            <p className="mt-4 text-xs font-bold uppercase tracking-[0.14em] text-teal-300">Established {siteConfig.established}</p>
            <div className="mt-3 space-y-1 text-xs leading-5">
              <p className="font-semibold text-slate-300">Website design &amp; development</p>
              <p className="font-bold text-white">Shadab Hasan Khan</p>
              <p className="text-slate-400">Web Development Secretary · Session 2026–27</p>
              <a
                href="https://github.com/Shadab-create"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-9 items-center gap-1 rounded-sm font-semibold text-teal-300 underline-offset-4 hover:text-white hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-300"
              >
                GitHub <span aria-hidden="true">↗</span>
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            </div>
          </div>

          <FooterColumn title="Explore" links={footerNavigation.explore} />
          <FooterColumn title="The club" links={footerNavigation.club} />

          <div>
            <h2 className="text-sm font-extrabold uppercase tracking-[0.13em] text-gold-200">Find us</h2>
            <address className="mt-5 not-italic">
              <ul className="grid gap-4 text-sm leading-6 text-slate-300">
                <li className="flex gap-3"><Icon name="location" className="mt-0.5 size-4 text-teal-300" /><span>{contact.addressLines.join(", ")}</span></li>
                <li className="flex gap-3"><Icon name="mail" className="mt-0.5 size-4 text-teal-300" /><a href={`mailto:${contact.email}`} className="rounded-sm hover:text-white">{contact.email}</a></li>
                <li className="flex gap-3"><Icon name="clock" className="mt-0.5 size-4 text-teal-300" /><span>{contact.officeHours}</span></li>
              </ul>
            </address>
          </div>
        </div>

        <div className="admin-access-bar flex flex-wrap items-center justify-between gap-x-6 gap-y-1.5 py-3">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-400">For club administrators</p>
          <Link href="/admin" className="admin-access-link inline-flex min-h-10 items-center gap-2 rounded-lg px-3 text-sm font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-300">
            Sign in to the admin workspace <Icon name="arrow-right" className="size-4" />
          </Link>
        </div>

        <div className="flex flex-col gap-5 pt-5 text-xs text-slate-400 sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} DRMC Science Club. A student organization of {siteConfig.college}.</p>
          <div className="flex items-center gap-3">
            {facebook && <a href={facebook.href} target="_blank" rel="noreferrer" aria-label={facebook.label} className="inline-flex size-9 items-center justify-center rounded-lg border border-white/15 text-slate-300 transition-colors hover:border-science-300/50 hover:text-white"><Icon name="facebook" className="size-4" /></a>}
            {instagram && <a href={instagram.href} target="_blank" rel="noreferrer" aria-label={instagram.label} className="inline-flex size-9 items-center justify-center rounded-lg border border-white/15 text-slate-300 transition-colors hover:border-science-300/50 hover:text-white"><Icon name="instagram" className="size-4" /></a>}
          </div>
        </div>
      </Container>
    </footer>
  );
}

function FooterColumn({ title, links }: { title: string; links: ReadonlyArray<{ label: string; href: string }> }) {
  return (
    <div>
      <h2 className="text-sm font-extrabold uppercase tracking-[0.13em] text-gold-200">{title}</h2>
      <ul className="mt-5 grid gap-3 text-sm text-slate-300">
        {links.map((item) => (
          <li key={item.href}>
            <Link href={item.href} className="rounded-sm transition-colors hover:text-white">{item.label}</Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
