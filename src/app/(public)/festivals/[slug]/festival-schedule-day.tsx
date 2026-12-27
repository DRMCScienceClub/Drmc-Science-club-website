"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Icon } from "@/components/ui/icon";
import Link from "next/link";
import type { FestivalScheduleDay as ScheduleDay } from "@/types/content";

function startMinutes(time: string) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
  return match ? Number(match[1]) * 60 + Number(match[2]) : Number.POSITIVE_INFINITY;
}

export function FestivalScheduleDay({ day, dayNumber }: { day: ScheduleDay; dayNumber: number }) {
  const listRef = useRef<HTMLOListElement>(null);
  const [sixRowsHeight, setSixRowsHeight] = useState<number | null>(null);
  const [moreBelow, setMoreBelow] = useState(false);
  const items = day.items.toSorted((a, b) => startMinutes(a.time) - startMinutes(b.time) || a.time.localeCompare(b.time));
  const scrollable = items.length > 6;
  const showDayNumber = day.label.trim().toLocaleLowerCase() !== `day ${dayNumber}`.toLocaleLowerCase();

  useEffect(() => {
    if (!scrollable) return;
    const list = listRef.current;
    if (!list) return;
    const update = () => {
      const firstSix = Array.from(list.children).slice(0, 6) as HTMLElement[];
      setSixRowsHeight(firstSix.reduce((height, row) => height + row.getBoundingClientRect().height, 0));
      setMoreBelow(list.scrollTop + list.clientHeight < list.scrollHeight - 2);
    };
    const observer = new ResizeObserver(update);
    observer.observe(list);
    Array.from(list.children).slice(0, 6).forEach(row => observer.observe(row));
    update();
    return () => observer.disconnect();
  }, [scrollable, day.items]);

  const listStyle = scrollable && sixRowsHeight
    ? { "--schedule-six-rows-height": `${Math.ceil(sixRowsHeight)}px` } as CSSProperties
    : undefined;

  return <article className="festival-schedule-day overflow-hidden rounded-3xl border border-surface-border bg-slate-50 shadow-card">
    <header className="flex items-center justify-between gap-4 border-b border-slate-200 bg-navy-950 px-6 py-5 text-white">
      <div>
        {showDayNumber && <p className="text-xs font-extrabold uppercase tracking-[0.13em] text-teal-300">Day {dayNumber}</p>}
        <h3 className={`${showDayNumber ? "mt-1 " : ""}font-display text-xl font-extrabold`}>{day.label}</h3>
      </div>
      <time dateTime={day.date} className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs font-bold text-science-100">{day.date}</time>
    </header>
    {items.length ? <div className={scrollable ? "festival-schedule-scroll" : undefined}>
      <ol ref={listRef} className={`divide-y divide-slate-200 px-6 ${scrollable ? "festival-schedule-events" : ""}`}
        style={listStyle} tabIndex={scrollable ? 0 : undefined}
        aria-label={scrollable ? `${day.label} events, scroll to see all ${items.length}` : undefined}
        onScroll={() => { const list = listRef.current; if (list) setMoreBelow(list.scrollTop + list.clientHeight < list.scrollHeight - 2); }}>
        {items.map((item, index) => <li key={`${item.time}-${item.title}-${index}`} className="grid gap-3 py-5 sm:grid-cols-[5.5rem_1fr]">
          {/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(item.time) ? <time dateTime={`${day.date}T${item.time}:00+06:00`} className="font-display text-lg font-black text-science-700">{item.time}{item.endTime && item.endDate === day.date ? `–${item.endTime}` : ""}</time> : <span className="text-sm font-bold text-science-700">{item.time || "Time to be announced"}</span>}
          <div className="min-w-0">
            <h4 className="break-words font-bold text-navy-950">{item.segmentSlug ? <Link href={`#segment-${encodeURIComponent(item.segmentSlug)}`} className="hover:underline focus-visible:underline">{item.title}</Link> : item.title}</h4>
            {item.kind === "continuous" && item.endDate && item.endDate !== day.date && <p className="mt-1 text-xs font-bold text-science-700">Continuous period through {item.endDate}{item.endTime ? `, ${item.endTime}` : ""}</p>}
            {item.description && <p className="mt-1 break-words text-sm leading-6 text-slate-600">{item.description}</p>}
            {item.venue && <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500"><Icon name="location" className="size-3.5" />{item.venue}</p>}
          </div>
        </li>)}
      </ol>
      {moreBelow && <p className="festival-schedule-hint" aria-hidden="true">Scroll for more events ↓</p>}
    </div> : <p className="px-6 py-5 text-sm text-slate-600">No events have been added for this day yet.</p>}
  </article>;
}
