import type { Metadata } from "next";
import { ExecutiveDirectory } from "@/components/features/executive-directory";
import { JoinCta } from "@/components/features/join-cta";
import { Container } from "@/components/ui/container";
import { PageHero } from "@/components/ui/page-hero";
import { getExecutiveMemberCount } from "@/data";
import { getCurrentPanel, getExecutivePanels } from "@/lib/content";

export const metadata: Metadata = {
  title: "Executive Panels",
  description: "Meet the current DRMC Science Club executive panel, moderator and advisers, and explore archived panels by session.",
  alternates: { canonical: "/executives" },
  openGraph: { url: "/executives" },
};

export default async function ExecutivesPage() {
  const executivePanels = await getExecutivePanels();
  const current = getCurrentPanel(executivePanels);

  return (
    <main>
      <div className="science-grid executives-continuous-grid">
        <PageHero eyebrow="Executives" title="The people who keep ideas moving." description="Student leaders organize the club's academic, technical, publication, and outreach work under the guidance of DRMC faculty." icon="users">
          {current && (
            <div className="grid grid-cols-2 gap-3 text-center">
              <div className="rounded-2xl border border-white/10 bg-white/5 px-5 py-4"><strong className="block text-2xl text-science-300">{current.session}</strong><span className="text-xs text-slate-400">Current session</span></div>
              <div className="rounded-2xl border border-white/10 bg-white/5 px-5 py-4"><strong className="block text-2xl text-science-300">{getExecutiveMemberCount(current)}</strong><span className="text-xs text-slate-400">Panel members</span></div>
            </div>
          )}
        </PageHero>
        <section className="executives-directory-section pb-12 pt-5 sm:pb-20 sm:pt-6">
          <Container>
            <ExecutiveDirectory panels={executivePanels} />
          </Container>
        </section>
      </div>
      <JoinCta />
    </main>
  );
}
