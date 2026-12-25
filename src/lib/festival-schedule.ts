import { dhakaIsoOrNull, dhakaLocalInput } from "@/lib/dhaka-time";
import type { FestivalScheduleDay } from "@/types/content";

export type ScheduleSegment = { id?: string; slug: string; title: string };
export type ScheduleItem = {
  id?: string;
  segmentId?: string;
  segmentSlug?: string;
  title: string;
  description?: string;
  venue?: string;
  time?: string;
  startAt?: string;
  endAt?: string;
  kind?: "session" | "continuous";
  needsReview?: boolean;
};
export type ScheduleDay = { date: string; label: string; items: ScheduleItem[] };

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;

export function validScheduleDate(value: string) {
  if (!datePattern.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** Exact slug matches only. Unmatched legacy rows stay unlinked for review. */
export function resolveLegacySchedule(days: ScheduleDay[], segments: ScheduleSegment[]): ScheduleDay[] {
  return days.map(day => ({ ...day, items: day.items.map(item => {
    if (item.segmentId || !item.segmentSlug) return item;
    const matches = segments.filter(segment => segment.slug === item.segmentSlug && uuid.test(segment.id ?? ""));
    return matches.length === 1 ? { ...item, segmentId: matches[0].id, needsReview: false } : { ...item, needsReview: true };
  }) }));
}

export function validateSchedule(days: ScheduleDay[], segments: ScheduleSegment[]): string[] {
  const errors: string[] = [];
  const ids = new Set(segments.map(segment => segment.id).filter(Boolean));
  const seen = new Set<string>();
  const seenDates = new Set<string>();
  days.forEach((day, dayIndex) => {
    if (!validScheduleDate(day.date)) errors.push(`Day ${dayIndex + 1}: enter a valid date.`);
    if (seenDates.has(day.date)) errors.push(`Day ${dayIndex + 1}: this date already has a schedule group.`);
    seenDates.add(day.date);
    day.items.forEach((item, itemIndex) => {
      const prefix = `Day ${dayIndex + 1}, entry ${itemIndex + 1}`;
      if (item.segmentId && !ids.has(item.segmentId)) errors.push(`${prefix}: choose a segment from this festival.`);
      if (!item.segmentId && !item.title.trim()) errors.push(`${prefix}: enter a title for a festival-wide item.`);
      // An unmatched historical slug is retained and flagged in the editor.
      const start = item.startAt?.trim() ?? "";
      const end = item.endAt?.trim() ?? "";
      if (end && !start) errors.push(`${prefix}: enter a start time before the end time.`);
      if (start && !end && !dhakaIsoOrNull(start)) errors.push(`${prefix}: enter a valid start time (Asia/Dhaka).`);
      if (start && end) {
        const startIso = dhakaIsoOrNull(start);
        const endIso = dhakaIsoOrNull(end);
        if (!startIso || !endIso || Date.parse(endIso) <= Date.parse(startIso)) errors.push(`${prefix}: end must be after start (Asia/Dhaka).`);
        else {
          if (dhakaLocalInput(startIso).slice(0, 10) !== day.date) errors.push(`${prefix}: start date must match its schedule day.`);
          if (item.kind !== "continuous" && dhakaLocalInput(endIso).slice(0, 10) !== day.date) errors.push(`${prefix}: choose Continuous period for an entry ending on another day.`);
        }
      }
      const key = [day.date, item.segmentId ?? item.title.trim().toLowerCase(), start || item.time || "", end, item.venue?.trim().toLowerCase() ?? "", item.description?.trim().toLowerCase() ?? ""].join("|");
      if (seen.has(key)) errors.push(`${prefix}: this appears to duplicate another entry. Change its time or details if it is a separate session.`);
      seen.add(key);
    });
  });
  return errors;
}

export function publicSchedule(days: ScheduleDay[], segments: ScheduleSegment[]): FestivalScheduleDay[] {
  const byId = new Map(segments.filter(segment => segment.id).map(segment => [segment.id, segment]));
  const entries = days.flatMap(day => day.items.map(item => {
    const legacyMatches = item.segmentSlug ? segments.filter(value => value.slug === item.segmentSlug) : [];
    const segment = item.segmentId ? byId.get(item.segmentId) : legacyMatches.length === 1 ? legacyMatches[0] : undefined;
    const start = item.startAt ? dhakaLocalInput(item.startAt) : "";
    const end = item.endAt ? dhakaLocalInput(item.endAt) : "";
    return { date: start.slice(0, 10) || day.date, label: day.label, item: {
      ...item,
      title: segment?.title ?? item.title,
      segmentSlug: segment?.slug ?? (!item.segmentId && legacyMatches.length === 1 ? item.segmentSlug : undefined),
      time: start ? start.slice(11, 16) : (item.time || "Time to be announced"),
      venue: item.venue ?? "",
      endTime: end ? end.slice(11, 16) : undefined,
      endDate: end ? end.slice(0, 10) : undefined,
    } };
  }));
  const result = new Map<string, FestivalScheduleDay>(days.map(day => [day.date, { date: day.date, label: day.label, items: [] }]));
  for (const entry of entries) {
    const group = result.get(entry.date) ?? { date: entry.date, label: entry.label || entry.date, items: [] };
    group.items.push(entry.item);
    result.set(entry.date, group);
  }
  return [...result.values()].sort((a, b) => a.date.localeCompare(b.date));
}
