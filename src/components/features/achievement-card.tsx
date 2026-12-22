import Image from "next/image";
import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import { StatusBadge } from "@/components/ui/status-badge";
import type { Achievement } from "@/types/content";
import { achievementDate, formatAchievementDate } from "@/lib/achievement-date";

function recipientLabel(recipients: string[]) {
  return recipients.join(" & ");
}

export function AchievementCard({ achievement }: { achievement: Achievement & { slug?: string } }) {
  const recipients = recipientLabel(achievement.recipients);
  const isPoster = /poster|artwork|certificate/i.test(achievement.image.alt);
  const hasMetadata = Boolean(achievement.organizer || achievement.location);
  const date = achievementDate(achievement as unknown as Record<string, unknown>, achievement.id);

  return (
    <article
      id={achievement.id}
      data-reveal="up"
      className="surface-card group flex h-full scroll-mt-28 flex-col overflow-hidden rounded-3xl border border-surface-border shadow-card"
    >
      <div className={`relative h-44 overflow-hidden sm:h-60 lg:h-64 ${isPoster ? "bg-slate-100" : "bg-navy-900"}`}>
        <Image
          src={achievement.image.src}
          alt={achievement.image.alt}
          fill
          sizes="(min-width: 1536px) 460px, (min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
          className={isPoster ? "object-contain p-3 transition-transform duration-500 group-hover:scale-[1.015]" : "object-cover transition-transform duration-500 group-hover:scale-[1.015]"}
        />
        <div className="absolute left-4 top-4">
          <StatusBadge tone={date.year ? "blue" : "slate"}>
            {formatAchievementDate(date)}
          </StatusBadge>
        </div>
      </div>

      <div className="flex flex-1 flex-col p-5 sm:p-6">
        <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-teal-700">
          {achievement.award}
        </p>
        <h2 className="mt-3 break-words font-display text-xl font-extrabold tracking-[-0.025em] text-navy-950">
          {achievement.slug ? (
            <Link href={`/achievements/${achievement.slug}`} className="rounded-sm transition-colors hover:text-science-700">
              {recipients}
            </Link>
          ) : recipients}
        </h2>
        <p className="mt-3 text-sm font-semibold leading-6 text-science-800">
          {achievement.competition}
        </p>

        {achievement.details.length > 0 && (
          <ul className="mt-4 space-y-2 text-sm leading-6 text-slate-600">
            {achievement.details.map((detail) => (
              <li key={detail} className="flex gap-2">
                <span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rounded-full bg-gold-400" />
                <span>{detail}</span>
              </li>
            ))}
          </ul>
        )}

        {hasMetadata && (
          <dl className="mt-auto space-y-2 border-t border-slate-100 pt-5 text-xs leading-5 text-slate-500">
            {achievement.organizer && (
              <div className="flex items-start gap-2">
                <Icon name="users" className="mt-0.5 size-4 shrink-0 text-teal-600" />
                <div>
                  <dt className="sr-only">Organizer</dt>
                  <dd>{achievement.organizer}</dd>
                </div>
              </div>
            )}
            {achievement.location && (
              <div className="flex items-start gap-2">
                <Icon name="location" className="mt-0.5 size-4 shrink-0 text-teal-600" />
                <div>
                  <dt className="sr-only">Location</dt>
                  <dd>{achievement.location}</dd>
                </div>
              </div>
            )}
          </dl>
        )}
        {achievement.slug && (
          <div className={hasMetadata ? "pt-4" : "mt-auto pt-5"}>
            <Link href={`/achievements/${achievement.slug}`} className="inline-flex min-h-11 items-center gap-2 text-sm font-extrabold text-science-700 hover:text-teal-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-science-600">
              View achievement <Icon name="arrow-right" className="size-4" />
            </Link>
          </div>
        )}
      </div>
    </article>
  );
}
