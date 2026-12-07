"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { mentorPositionLabels, type Mentor } from "@/lib/mentors";

export function MentorCard({ mentor, preview = false, full = false, href }: { mentor: Mentor; preview?: boolean; full?: boolean; href?: string }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const card = (
    <article className="surface-card flex h-full min-w-0 flex-col rounded-3xl border border-surface-border p-5 shadow-card sm:p-6">
      <div className="flex items-start gap-4">
        <div className="relative size-20 shrink-0 overflow-hidden rounded-2xl border border-teal-300/30 bg-navy-900 sm:size-24">
          {mentor.portrait_url && mentor.portrait_url !== failedUrl ? (
            <Image src={mentor.portrait_url} alt={`Portrait of ${mentor.name || mentorPositionLabels[mentor.position]}`} fill sizes="(min-width: 640px) 96px, 80px" className="object-cover" style={{ objectPosition: `${mentor.portrait_x}% ${mentor.portrait_y}%` }} unoptimized={mentor.portrait_url.startsWith("blob:")} onError={() => setFailedUrl(mentor.portrait_url)} />
          ) : <span aria-hidden="true" className="grid size-full place-items-center font-display text-3xl font-bold text-teal-200">{mentor.name.trim().charAt(0) || "✦"}</span>}
        </div>
        <div className="min-w-0 pt-1">
          <p className="text-[0.65rem] font-extrabold uppercase tracking-[0.14em] text-teal-700">{mentorPositionLabels[mentor.position]}</p>
          {full ? <h2 className="mt-2 break-words font-display text-xl font-extrabold leading-snug text-navy-950">{mentor.name}</h2> : <h3 className="mt-2 break-words font-display text-lg font-extrabold leading-snug text-navy-950">{mentor.name || (preview ? "Name not added" : "")}</h3>}
          <p className="mt-1 break-words text-sm font-semibold text-slate-600">{mentor.role_title || (preview ? "Displayed role not added" : "")}</p>
        </div>
      </div>
      <blockquote className={`mt-5 min-w-0 break-words border-l-2 border-teal-400 pl-4 text-base leading-7 text-slate-700 ${full ? "whitespace-pre-wrap" : "line-clamp-5 whitespace-pre-line"}`}>
        {mentor.quote || (preview ? "Quote not added yet." : "")}
      </blockquote>
      {href && !full && <span className="mt-auto pt-5 text-sm font-extrabold text-teal-700 group-hover:text-science-700">Read full message <span aria-hidden="true">→</span></span>}
    </article>
  );
  return href && !preview && !full
    ? <Link href={href} aria-label={`Read the full message from ${mentor.name}`} className="group block h-full rounded-3xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-science-600">{card}</Link>
    : card;
}
