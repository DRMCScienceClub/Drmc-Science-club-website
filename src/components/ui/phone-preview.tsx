"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Icon } from "@/components/ui/icon";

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
  const segmentMenu = useRef<HTMLDetailsElement>(null);
  const segmentSearch = useRef<HTMLInputElement>(null);
  const [segmentQuery, setSegmentQuery] = useState("");
  const [expanded, setExpanded] = useState(false);
  const collapsible = count > limit;
  const matchingSegments = segments?.filter((segment) => segment.title.toLocaleLowerCase().includes(segmentQuery.trim().toLocaleLowerCase())) ?? [];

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

  useEffect(() => {
    if (!segments) return;
    function closeOnOutsideClick(event: PointerEvent) {
      if (segmentMenu.current && !segmentMenu.current.contains(event.target as Node)) segmentMenu.current.open = false;
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape" && segmentMenu.current?.open) {
        segmentMenu.current.open = false;
        segmentMenu.current.querySelector("summary")?.focus();
      }
    }
    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [segments]);

  function jumpToSegment(slug: string) {
    const target = document.getElementById(`segment-${slug}`);
    if (!target) return;
    if (segmentMenu.current) segmentMenu.current.open = false;
    setSegmentQuery("");
    setExpanded(true);
    requestAnimationFrame(() => {
      target.scrollIntoView({ block: "center" });
      target.querySelector("a")?.focus({ preventScroll: true });
    });
  }

  if (!collapsible) return children;
  return <>
    {segments && <details ref={segmentMenu} className="phone-preview-control relative mt-4 text-navy-950" onToggle={(event) => {
      if (event.currentTarget.open) requestAnimationFrame(() => segmentSearch.current?.focus());
    }}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-xl border border-surface-border bg-paper-50 px-3 text-sm font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-science-700 [&::-webkit-details-marker]:hidden">
        <span>Jump to a segment <span className="font-medium text-slate-500">({count})</span></span>
        <Icon name="chevron-down" className="size-4 shrink-0 text-science-700" />
      </summary>
      <div className="absolute inset-x-0 top-full z-30 mt-1 rounded-xl border border-surface-border bg-paper-50 p-2 shadow-xl">
        <input ref={segmentSearch} type="search" aria-label="Search festival segments" placeholder="Search segments…" value={segmentQuery} onChange={(event) => setSegmentQuery(event.target.value)} className="min-h-11 w-full rounded-lg border border-surface-border bg-paper-50 px-3 text-base text-navy-950 placeholder:text-slate-500 focus-visible:outline-2 focus-visible:outline-science-700" />
        <div className="mt-2 max-h-64 overflow-y-auto overscroll-contain" aria-label="Festival segments">
          {matchingSegments.length ? matchingSegments.map((segment) => <button key={segment.slug} type="button" onClick={() => jumpToSegment(segment.slug)} className="block min-h-11 w-full rounded-lg px-3 py-2 text-left text-sm font-semibold leading-5 text-navy-950 hover:bg-science-50 focus-visible:bg-science-50 focus-visible:outline-2 focus-visible:outline-science-700">{segment.title}</button>) : <p className="px-3 py-3 text-sm text-slate-600">No matching segments</p>}
        </div>
      </div>
    </details>}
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
