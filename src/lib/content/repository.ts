import "server-only";
import {publishedCaAwardResults} from "@/lib/campus-ambassador";

import {
  achievements as fallbackAchievements,
  activities as fallbackActivities,
  executivePanels as fallbackExecutivePanels,
  festivals as fallbackFestivals,
  magazines as fallbackMagazines,
} from "@/data";
import type {
  Achievement,
  Activity,
  ContentImage,
  ExecutivePanel,
  Festival,
  MagazineIssue,
  Notice,
} from "@/types/content";
import { festivalDurationDays } from "@/lib/festival-duration";
import { achievementDate, compareAchievements } from "@/lib/achievement-date";
import { publicSchedule } from "@/lib/festival-schedule";

type ContentTable =
  | "festivals"
  | "activities"
  | "achievements"
  | "magazines"
  | "executive_panels"
  | "notifications";

type ContentRow = {
  id: string;
  title: string;
  slug: string;
  summary: string;
  status: "published" | "archived";
  is_featured: boolean;
  cover_image_url: string | null;
  data: Record<string, unknown> | null;
  published_at: string;
  updated_at: string;
  [key: string]: unknown;
};

export type PublicAchievement = Achievement & {
  slug: string;
  title: string;
  summary: string;
  publishedAt?: string;
  updatedAt?: string;
};

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const isPublicContentDatabaseConfigured = Boolean(
  supabaseUrl && supabaseKey,
);

const shouldUseStaticFallback = !isPublicContentDatabaseConfigured;

function imageWithSource(
  image: ContentImage | undefined,
  src: string | null,
  title: string,
): ContentImage | undefined {
  if (!src) return image;
  return {
    src,
    alt: image?.alt ?? title,
    width: image?.width ?? 1600,
    height: image?.height ?? 900,
  };
}

function calendarDateLabel(start: string | undefined, end?: string): string {
  const valid = (value: string | undefined) => festivalDurationDays(value, value) === 1;
  if (!valid(start)) return "To be announced";
  if (end && (!valid(end) || festivalDurationDays(start, end) === null)) return "To be announced";
  const format = (value: string) => new Intl.DateTimeFormat("en-GB", {
    day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Dhaka",
  }).format(new Date(`${value}T12:00:00+06:00`));
  if (!valid(end) || end === start) return format(start!);
  return `${format(start!)} – ${format(end!)}`;
}

async function queryRows(
  table: ContentTable,
  filters: Record<string, string> = {},
): Promise<ContentRow[]> {
  if (!supabaseUrl || !supabaseKey) return [];

  const search = new URLSearchParams({
    select: "*",
    status: "eq.published",
    published_at: `lte.${new Date().toISOString()}`,
    order: "published_at.desc,slug.asc",
    ...filters,
  });
  const rows: ContentRow[] = [];
  const pageSize = 500;
  let offset = 0;
  do {
    let response: Response;
    try {
      response = await fetch(`${supabaseUrl}/rest/v1/${table}?${search}`, {
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
          Accept: "application/json",
          Prefer: "count=exact",
          Range: `${offset}-${offset + pageSize - 1}`,
        },
        next: { revalidate: 300, tags: [`content:${table}`] },
      });
    } catch (cause) {
      throw new Error(`Unable to load published ${table} (network request failed).`, { cause });
    }
    if (!response.ok) {
      throw new Error(`Unable to load published ${table} (${response.status}).`);
    }
    const page = (await response.json()) as ContentRow[];
    rows.push(...page);
    const totalText = response.headers.get("content-range")?.split("/")[1];
    const total = totalText && totalText !== "*" ? Number(totalText) : undefined;
    if (filters.limit || (total !== undefined ? rows.length >= total : page.length < pageSize)) break;
    if (page.length === 0) throw new Error(`Unable to page through published ${table}.`);
    offset += page.length;
  } while (true);
  return rows;
}

function festivalFromRow(row: ContentRow): Festival {
  const data = (row.data ?? {}) as unknown as Festival;
  return {
    ...data,
    schedule: publicSchedule(Array.isArray(data.schedule) ? data.schedule : [], Array.isArray(data.segments) ? data.segments : []),
    publicationStatus:row.status,
    results:data.resultsManaged?[]:Array.isArray(data.results)?data.results.filter(result=>result.status==="published" || result.status===undefined):[],
    slug: row.slug,
    title: row.title,
    summary: row.summary,
    dateLabel: calendarDateLabel(data.startDate, data.endDate),
    featured: row.is_featured,
    coverImage:
      imageWithSource(data.coverImage, row.cover_image_url, row.title) ??
      data.coverImage,
  };
}

function activityFromRow(row: ContentRow): Activity {
  const data = (row.data ?? {}) as unknown as Activity;
  return {
    ...data,
    slug: row.slug,
    title: row.title,
    excerpt: row.summary,
    dateLabel: calendarDateLabel(data.date, data.endDate),
    featured: row.is_featured,
    image:
      imageWithSource(data.image, row.cover_image_url, row.title) ?? data.image,
  };
}

function achievementFromRow(row: ContentRow): PublicAchievement {
  const data = (row.data ?? {}) as unknown as Achievement;
  const date = achievementDate({
    ...data,
    achievement_year: row.achievement_year,
    achievement_month: row.achievement_month,
    achievement_day: row.achievement_day,
    display_order: row.display_order,
  }, row.id);
  return {
    ...data,
    year: date.year,
    month: date.month,
    day: date.day,
    displayOrder: date.displayOrder,
    id: row.id,
    slug: row.slug,
    title: row.title,
    summary: row.summary,
    image:
      imageWithSource(data.image, row.cover_image_url, row.title) ?? data.image,
    publishedAt: row.published_at,
    updatedAt: row.updated_at,
  };
}

function magazineFromRow(row: ContentRow): MagazineIssue {
  const data = (row.data ?? {}) as unknown as MagazineIssue;
  return {
    ...data,
    slug: row.slug,
    title: row.title,
    description: row.summary,
    featured: row.is_featured,
    // The issue date is editorial content. The row timestamp controls when
    // this CMS record became public and must not replace the magazine date.
    publishedAt: data.publishedAt || row.published_at,
    coverImage:
      imageWithSource(data.coverImage, row.cover_image_url, row.title) ??
      data.coverImage,
  };
}

function executivePanelFromRow(row: ContentRow): ExecutivePanel {
  const data = (row.data ?? {}) as unknown as ExecutivePanel;
  return {
    ...data,
    title: row.title,
    summary: row.summary,
    groupImage:
      imageWithSource(data.groupImage, row.cover_image_url, row.title) ??
      data.groupImage,
  };
}

function orderExecutivePanels(panels: ExecutivePanel[]) {
  return panels.toSorted((first, second) => {
    if (first.isCurrent !== second.isCurrent) return first.isCurrent ? -1 : 1;
    const firstOrder = typeof first.displayOrder === "number"
      ? first.displayOrder
      : Number.MAX_SAFE_INTEGER;
    const secondOrder = typeof second.displayOrder === "number"
      ? second.displayOrder
      : Number.MAX_SAFE_INTEGER;
    return firstOrder - secondOrder
      || second.endYear - first.endYear
      || second.startYear - first.startYear;
  });
}

function notificationFromRow(row: ContentRow): Notice {
  const tone = row.tone;
  const linkUrl = typeof row.link_url === "string" ? row.link_url : "";
  const linkLabel =
    typeof row.link_label === "string" && row.link_label.trim()
      ? row.link_label
      : "Learn more";

  return {
    id: row.id,
    updatedAt: row.updated_at,
    title: row.title,
    message: typeof row.message === "string" ? row.message : "",
    startsAt:
      typeof row.starts_at === "string" ? row.starts_at : row.published_at,
    endsAt:
      typeof row.ends_at === "string"
        ? row.ends_at
        : "9999-12-31T23:59:59.999Z",
    tone:
      tone === "announcement" || tone === "urgent" ? tone : "info",
    ...(linkUrl
      ? {
          link: {
            label: linkLabel,
            href: linkUrl,
            external: /^https?:\/\//i.test(linkUrl),
          },
        }
      : {}),
  };
}

function fallbackAchievement(record: Achievement): PublicAchievement {
  return {
    ...record,
    slug: record.id,
    title: `${record.award} · ${record.recipients.join(", ")}`,
    summary:
      record.details[0] ??
      `${record.recipients.join(", ")} at ${record.competition}.`,
  };
}

export async function getFestivals(): Promise<Festival[]> {
  if (shouldUseStaticFallback) return [...fallbackFestivals];
  const rows = await queryRows("festivals");
  return rows.map(festivalFromRow);
}

export async function getFestival(slug: string): Promise<Festival | undefined> {
  if (shouldUseStaticFallback) {
    return fallbackFestivals.find((record) => record.slug === slug);
  }
  const rows = await queryRows("festivals", { slug: `eq.${slug}`, status:"in.(published,archived)", limit: "1" });
  const row=rows.at(0);
  if(!row)return undefined;
  const festival=festivalFromRow(row);
  {
    const search=new URLSearchParams({select:"segment_slug,position,recipient,institution,category,grade,result_type,is_tie,status,project,members,awards,across_categories,historical_missing,public_note,source_reference",festival_id:`eq.${row.id}`,status:"eq.published",order:"sort_order.asc"});
    const response=await fetch(`${supabaseUrl}/rest/v1/festival_results?${search}`,{headers:{apikey:supabaseKey!,Authorization:`Bearer ${supabaseKey}`,Accept:"application/json"},next:{revalidate:300,tags:["content:festivals"]}});
    if(!response.ok)throw new Error("Unable to load published festival results.");
    const resultRows=await response.json() as Array<{segment_slug:string;position:string;recipient:string;institution:string;category:string;grade:string;result_type:"individual"|"team";is_tie:boolean;status:"published"}>;
    festival.results=festival.results.concat(resultRows.map(result=>({...result,segment:festival.segments.find(s=>s.slug===result.segment_slug)?.title??result.segment_slug,segmentSlug:result.segment_slug,position:result.position,recipient:result.recipient,institution:result.institution,category:result.category,grade:result.grade,resultType:result.result_type,isTie:result.is_tie,status:result.status})));
  }
  {
    const search=new URLSearchParams({select:"award,recipient,institution,status",festival_id:`eq.${row.id}`,status:"eq.published"});
    const response=await fetch(`${supabaseUrl}/rest/v1/campus_ambassador_awards?${search}`,{
      headers:{apikey:supabaseKey!,Authorization:`Bearer ${supabaseKey}`,Accept:"application/json"},
      next:{revalidate:300,tags:["content:festivals"]},
    });
    if(!response.ok)throw new Error("Unable to load published Campus Ambassador results.");
    const caRows=await response.json() as Array<{award:string;recipient:string;institution:string;status:"published"}>;
    festival.results=festival.results.concat(publishedCaAwardResults(caRows));
  }
  return festival;
}

export async function getActivities(): Promise<Activity[]> {
  if (shouldUseStaticFallback) return [...fallbackActivities];
  const rows = await queryRows("activities");
  return rows.map(activityFromRow);
}

export async function getActivity(slug: string): Promise<Activity | undefined> {
  if (shouldUseStaticFallback) {
    return fallbackActivities.find((record) => record.slug === slug);
  }
  const rows = await queryRows("activities", { slug: `eq.${slug}`, limit: "1" });
  return rows.map(activityFromRow).at(0);
}

export async function getAchievements(): Promise<PublicAchievement[]> {
  if (shouldUseStaticFallback) {
    return fallbackAchievements.map(fallbackAchievement).sort((a, b) => compareAchievements(achievementDate(a as unknown as Record<string, unknown>, a.id), achievementDate(b as unknown as Record<string, unknown>, b.id)));
  }
  const rows = await queryRows("achievements");
  return rows.map(achievementFromRow).sort((a, b) => compareAchievements(achievementDate(a as unknown as Record<string, unknown>, a.id), achievementDate(b as unknown as Record<string, unknown>, b.id)));
}

export async function getAchievement(
  slug: string,
): Promise<PublicAchievement | undefined> {
  if (shouldUseStaticFallback) {
    return fallbackAchievements
      .map(fallbackAchievement)
      .find((record) => record.slug === slug);
  }
  const rows = await queryRows("achievements", { slug: `eq.${slug}`, limit: "1" });
  return rows.map(achievementFromRow).at(0);
}

export async function getMagazines(): Promise<MagazineIssue[]> {
  if (shouldUseStaticFallback) return [...fallbackMagazines].sort(compareMagazines);
  const rows = await queryRows("magazines");
  return rows.map(magazineFromRow).sort(compareMagazines);
}

function compareMagazines(a: MagazineIssue, b: MagazineIssue): number {
  return b.year - a.year || a.slug.localeCompare(b.slug);
}

export async function getMagazine(
  identifier: string | number,
): Promise<MagazineIssue | undefined> {
  if (shouldUseStaticFallback) {
    return fallbackMagazines.find(
      (record) =>
        record.slug === String(identifier) || record.year === Number(identifier),
    );
  }
  const rows = await queryRows("magazines");
  const records = rows.map(magazineFromRow);
  return records
    .find(
      (record) =>
        record.slug === String(identifier) || record.year === Number(identifier),
    );
}

export async function getExecutivePanels(): Promise<ExecutivePanel[]> {
  if (shouldUseStaticFallback) return orderExecutivePanels([...fallbackExecutivePanels]);
  const rows = await queryRows("executive_panels");
  return orderExecutivePanels(rows.map(executivePanelFromRow));
}

export async function getNotifications(): Promise<Notice[]> {
  if (shouldUseStaticFallback) return [];
  const rows = await queryRows("notifications");
  return rows.map(notificationFromRow);
}

export function getActiveNotification(
  notices: readonly Notice[],
  referenceDate: Date = new Date(),
) {
  const timestamp = referenceDate.getTime();
  return notices.find((notice) => {
    const startsAt = new Date(notice.startsAt).getTime();
    const endsAt = new Date(notice.endsAt).getTime();
    return timestamp >= startsAt && timestamp <= endsAt;
  });
}

export function getCurrentPanel(panels: readonly ExecutivePanel[]) {
  return panels.find((panel) => panel.isCurrent) ?? panels[0];
}

export function getFeaturedFestivalRecord(festivals: readonly Festival[]) {
  // Local fixtures have no publication status; database records are filtered by RLS
  // and the explicit published status query before reaching this selector.
  const published = festivals
    .filter((festival) => festival.publicationStatus === undefined || festival.publicationStatus === "published")
    .toSorted((a, b) => b.year - a.year || (b.endDate ?? "").localeCompare(a.endDate ?? "") || a.slug.localeCompare(b.slug));
  return published.find((festival) => festival.featured) ?? published[0];
}

export function getFeaturedMagazineRecord(magazines: readonly MagazineIssue[]) {
  return magazines.find((magazine) => magazine.featured)
    ?? magazines.toSorted((a,b) => b.year-a.year || b.volume.localeCompare(a.volume) || a.slug.localeCompare(b.slug))[0];
}
