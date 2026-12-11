import Link from "next/link";
import { Container } from "@/components/ui/container";
import { Icon } from "@/components/ui/icon";

export type SiteNotice = {
  title: string;
  message: string;
  tone: "info" | "announcement" | "urgent";
  href?: string;
  action?: string;
};

export function NotificationBar({ notice }: { notice: SiteNotice }) {
  const tone = {
    info: { label: "Club notice", border: "border-l-science-400", badge: "text-science-200" },
    announcement: { label: "Announcement", border: "border-l-teal-300", badge: "text-teal-200" },
    urgent: { label: "Important update", border: "border-l-gold-300", badge: "text-gold-200" },
  }[notice.tone];

  return (
    <aside aria-label="Site announcement" className="border-b border-science-400/25 bg-[#071522] text-white">
      <Container className="py-2.5 sm:py-3">
        <div className={`grid min-w-0 gap-3 rounded-xl border border-white/15 border-l-4 ${tone.border} bg-white/[0.055] px-4 py-3 shadow-sm sm:px-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center lg:gap-6`}>
          <div className="min-w-0">
            <p className={`text-[0.7rem] font-extrabold uppercase tracking-[0.14em] ${tone.badge}`}>{tone.label}</p>
            <div className="mt-1 flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <p className="text-sm font-extrabold leading-6 text-white sm:text-base">{notice.title}</p>
              {notice.message && <p className="min-w-0 text-sm leading-6 text-slate-200 sm:text-[0.9375rem]">{notice.message}</p>}
            </div>
          </div>
          {notice.href && notice.action && (
            <Link href={notice.href} className="inline-flex min-h-10 w-fit items-center justify-center gap-2 rounded-lg border border-teal-200/40 bg-teal-200 px-3.5 py-2 text-sm font-extrabold text-[#08131f] transition-colors hover:bg-teal-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
              {notice.action}
              <Icon name="arrow-right" className="size-4" />
            </Link>
          )}
        </div>
      </Container>
    </aside>
  );
}
