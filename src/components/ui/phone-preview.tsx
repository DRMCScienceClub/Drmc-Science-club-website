"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";

type Props = {
  children: ReactNode;
  count: number;
  limit: 1 | 3 | 4 | 6;
  label: string;
  segments?: { slug: string; title: string }[];
};

export function PhonePreview({ children, count, limit, label, segments }: Props) {
  const id = useId();
  const list = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const collapsible = count > limit;

  useEffect(() => {
    if (!collapsible) return;
    function revealTarget() {
      const target = document.querySelector(":target");
      if (!target || !list.current?.contains(target) || target.getClientRects().length) return;
      setExpanded(true);
      requestAnimationFrame(() => target.scrollIntoView({ block: "center" }));
    }
    revealTarget();
    window.addEventListener("hashchange", revealTarget);
    return () => window.removeEventListener("hashchange", revealTarget);
  }, [collapsible]);

  if (!collapsible) return children;
  return <>
    {segments && <select
      className="phone-preview-control mt-4 min-h-11 w-full rounded-xl border border-surface-border bg-paper-50 px-3 text-base text-navy-950"
      aria-label="Jump to a festival segment"
      value=""
      onChange={event => {
        const target = document.getElementById(event.currentTarget.value);
        if (!target) return;
        setExpanded(true);
        requestAnimationFrame(() => {
          target.scrollIntoView({ block: "center" });
          target.querySelector("a")?.focus({ preventScroll: true });
        });
      }}
    >
      <option value="">Jump to a segment ({count})</option>
      {segments.map(segment => <option key={segment.slug} value={`segment-${segment.slug}`}>{segment.title}</option>)}
    </select>}
    <div ref={list} id={id} className="contents phone-preview" data-limit={expanded ? undefined : limit}>
      {children}
    </div>
    <button type="button" aria-expanded={expanded} aria-controls={id}
      className="phone-preview-control mt-3 min-h-11 w-full rounded-xl border border-surface-border bg-paper-50 px-3 text-sm font-bold text-science-700"
      onClick={() => {
        setExpanded(!expanded);
        if (!expanded) requestAnimationFrame(() => {
          const first = list.current?.firstElementChild?.children[limit];
          first?.querySelector("a")?.focus({ preventScroll: true });
        });
      }}>
      {expanded ? "Show fewer" : `Show all ${count}`} {label}
    </button>
  </>;
}
