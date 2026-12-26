import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { publicationStatuses, type CmsResource, type PublicationStatus } from "@/lib/cms/resources";
import { achievementDate, compareAchievements } from "@/lib/achievement-date";

export type CmsRecord = Record<string, unknown> & {
  id: string;
  title: string;
  slug: string;
  status: PublicationStatus;
  is_featured?: boolean;
  summary?: string;
  data?: Record<string, unknown> | null;
  published_at?: string | null;
  created_at?: string;
  updated_at?: string;
};

export type CmsListOptions = {
  all?: boolean;
  page?: number;
  pageSize?: number;
  search?: string;
  status?: string;
  sort?: string;
  direction?: string;
};

export type AdminMediaAsset = {
  id: string;
  bucket: "cms-staging" | "cms-public";
  object_path: string;
  original_name: string;
  mime_type: string;
  byte_size: number;
  width: number | null;
  height: number | null;
  alt_text: string;
  caption: string;
  credit: string;
  status: PublicationStatus;
  public_url: string | null;
  preview_url: string | null;
  uploaded_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
};

export type PublishedMediaChoice = Pick<
  AdminMediaAsset,
  "id" | "original_name" | "mime_type" | "width" | "height" | "alt_text" | "public_url"
>;

export type MediaListOptions = {
  all?: boolean;
  page?: number;
  pageSize?: number;
  search?: string;
  status?: string;
  kind?: string;
};

function cleanSearch(value: string) {
  return value.replace(/[%_,()]/g, " ").replace(/\s+/g, " ").trim().slice(0, 100);
}

export async function listCmsRecords(
  resource: CmsResource,
  options: CmsListOptions = {},
) {
  const supabase = await createSupabaseServerClient();
  const pageSize = Math.min(Math.max(options.pageSize ?? 12, 1), 50);
  const page = Math.max(options.page ?? 1, 1);
  if (resource.key === "achievements") {
    const search = cleanSearch(options.search ?? "");
    const records: CmsRecord[] = [];
    const batchSize = 500;
    let offset = 0;
    while (true) {
      let query = supabase.from("achievements").select("*");
      if (search) query = query.ilike("title", `%${search}%`);
      if (options.status && ["draft", "published", "archived"].includes(options.status)) query = query.eq("status", options.status);
      const { data, error } = await query.order("id").range(offset, offset + batchSize - 1);
      if (error) throw new Error(`Unable to load achievements: ${error.message}`);
      records.push(...(data ?? []) as CmsRecord[]);
      if (!data || data.length < batchSize) break;
      offset += data.length;
    }
    records.sort((a, b) => compareAchievements(
      achievementDate({ ...(a.data ?? {}), ...a }, a.id),
      achievementDate({ ...(b.data ?? {}), ...b }, b.id),
    ));
    return { records: options.all ? records : records.slice((page - 1) * pageSize, page * pageSize), count: records.length,
      page, pageSize, totalPages: Math.max(1, Math.ceil(records.length / pageSize)) };
  }
  const start = (page - 1) * pageSize;
  const allowedSorts = new Set(["updated_at", "created_at", "title", "published_at"]);
  const sort = allowedSorts.has(options.sort ?? "") ? options.sort! : "updated_at";

  let query = supabase
    .from(resource.table)
    .select("*", { count: "exact" });

  const search = cleanSearch(options.search ?? "");
  if (search) query = query.ilike("title", `%${search}%`);
  if (options.status && ["draft", "published", "archived"].includes(options.status)) {
    query = query.eq("status", options.status);
  }

  const records: CmsRecord[] = [];
  let count = 0;
  const batchSize = options.all ? 500 : pageSize;
  for (let offset = options.all ? 0 : start; ; offset += batchSize) {
    const { data, count: total, error } = await query
      .order(sort, { ascending: options.direction === "asc", nullsFirst: false })
      .order("id", { ascending: true })
      .range(offset, offset + batchSize - 1);
    if (error) throw new Error(`Unable to load ${resource.label.toLowerCase()}: ${error.message}`);
    records.push(...(data ?? []) as CmsRecord[]);
    count = total ?? 0;
    if (!options.all || !data || data.length < batchSize) break;
  }

  return {
    records,
    count,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil((count ?? 0) / pageSize)),
  };
}

export async function getCmsRecord(resource: CmsResource, id: string) {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from(resource.table)
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error) throw new Error(`Unable to load this ${resource.singular}: ${error.message}`);
  if (!data || resource.key !== "festivals") return data as CmsRecord | null;
  const record = data as CmsRecord;
  const source = record.data ?? {};
  const segments = Array.isArray(source.segments) ? source.segments as Array<Record<string, unknown>> : [];
  const { data: rows, error: segmentError } = await supabase.from("festival_segments").select("id,slug").eq("festival_id", id);
  if (segmentError) throw new Error(`Unable to load festival segments: ${segmentError.message}`);
  const bySlug = new Map((rows ?? []).map(row => [row.slug, row.id]));
  record.data = { ...source, segments: segments.map(segment => ({ ...segment, id: segment.id ?? bySlug.get(String(segment.slug ?? "")) })) };
  return record;
}

export async function getCmsOverview() {
  const supabase = await createSupabaseServerClient();
  const resources = [
    ["festivals", "Festivals"],
    ["activities", "Activities"],
    ["achievements", "Achievements"],
    ["magazines", "Magazines"],
    ["executive_panels", "Executive panels"],
    ["notifications", "Notifications"],
  ] as const;

  const counts = await Promise.all(
    resources.map(async ([table, label]) => {
      const [allResult, publishedResult, draftResult] = await Promise.all([
        supabase.from(table).select("id", { count: "exact", head: true }),
        supabase.from(table).select("id", { count: "exact", head: true }).eq("status", "published"),
        supabase.from(table).select("id", { count: "exact", head: true }).eq("status", "draft"),
      ]);
      const error = allResult.error ?? publishedResult.error ?? draftResult.error;
      if (error) throw new Error(`Unable to calculate ${label}: ${error.message}`);
      return {
        table,
        label,
        total: allResult.count ?? 0,
        published: publishedResult.count ?? 0,
        drafts: draftResult.count ?? 0,
      };
    }),
  );

  const recentBatches = await Promise.all(
    resources.map(async ([table, label]) => {
      const { data, error } = await supabase
        .from(table)
        .select("id,title,slug,status,updated_at")
        .order("updated_at", { ascending: false })
        .limit(4);
      if (error) throw new Error(`Unable to load recent ${label.toLowerCase()}: ${error.message}`);
      return (data ?? []).map((record) => ({ ...record, table, type: label }));
    }),
  );

  const recent = recentBatches
    .flat()
    .sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)))
    .slice(0, 8);

  const now = new Date().toISOString();
  const [{ count: newContactCount }, { count: newJoinCount }, { count: activeNotificationCount }] = await Promise.all([
    supabase.from("contact_submissions").select("id", { count: "exact", head: true }).eq("status", "new"),
    supabase.from("join_submissions").select("id", { count: "exact", head: true }).eq("status", "new"),
    supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("status", "published")
      .lte("starts_at", now)
      .or(`ends_at.is.null,ends_at.gte.${now}`),
  ]);

  return {
    counts,
    recent,
    submissions: (newContactCount ?? 0) + (newJoinCount ?? 0),
    activeNotifications: activeNotificationCount ?? 0,
  };
}

export async function listSubmissions(kind: "contact" | "join", status?: string) {
  const supabase = await createSupabaseServerClient();
  const table = kind === "contact" ? "contact_submissions" : "join_submissions";
  let query = supabase.from(table).select("*").order("created_at", { ascending: false }).limit(100);
  if (status && ["new", "in_review", "resolved", "spam", "archived"].includes(status)) {
    query = query.eq("status", status);
  }
  const { data, error } = await query;
  if (error) throw new Error(`Unable to load ${kind} submissions: ${error.message}`);
  return (data ?? []) as Array<Record<string, unknown>>;
}

export async function listAdminProfiles(client?: ReturnType<typeof createSupabaseAdminClient>) {
  const supabase = client ?? await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("id,email,display_name,role,is_active,last_signed_in_at,created_at")
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Unable to load administrator profiles: ${error.message}`);
  return data ?? [];
}

export async function getPublicContactSetting() {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("site_settings")
    .select("value")
    .eq("key", "public_contact")
    .maybeSingle();
  if (error) throw new Error(`Unable to load contact settings: ${error.message}`);
  return data?.value && typeof data.value === "object"
    ? data.value as Record<string, unknown>
    : {};
}

export async function getPrivateRoleContactSetting() {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("site_settings")
    .select("value")
    .eq("key", "contact_role_phones")
    .maybeSingle();
  if (error) throw new Error(`Unable to load role contact settings: ${error.message}`);
  return data?.value && typeof data.value === "object"
    ? data.value as Record<string, unknown>
    : {};
}

export async function listAuditLogs() {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("audit_logs")
    .select("id,actor_email,action,entity_type,entity_id,created_at")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new Error(`Unable to load audit history: ${error.message}`);
  return data ?? [];
}

export async function listMediaAssets(options: MediaListOptions = {}) {
  const supabase = await createSupabaseServerClient();
  const pageSize = Math.min(Math.max(options.pageSize ?? 25, 1), 50);
  const page = Math.max(options.page ?? 1, 1);
  const start = (page - 1) * pageSize;
  let query = supabase
    .from("media_assets")
    .select("*", { count: "exact" });

  const search = cleanSearch(options.search ?? "");
  if (search) {
    query = query.or(`original_name.ilike.%${search}%,alt_text.ilike.%${search}%,caption.ilike.%${search}%,credit.ilike.%${search}%`);
  }
  if (options.status && publicationStatuses.includes(options.status as PublicationStatus)) {
    query = query.eq("status", options.status);
  }
  if (options.kind === "images") query = query.like("mime_type", "image/%");
  if (options.kind === "documents") query = query.eq("mime_type", "application/pdf");

  const assets: Omit<AdminMediaAsset, "preview_url">[] = [];
  let count = 0;
  const batchSize = options.all ? 500 : pageSize;
  for (let offset = options.all ? 0 : start; ; offset += batchSize) {
    const { data, count: total, error } = await query
      .order("created_at", { ascending: false })
      .order("id", { ascending: true })
      .range(offset, offset + batchSize - 1);
    if (error) throw new Error(`Unable to load media: ${error.message}`);
    assets.push(...(data ?? []) as Omit<AdminMediaAsset, "preview_url">[]);
    count = total ?? 0;
    if (!options.all || !data || data.length < batchSize) break;
  }
  const records = await Promise.all(assets.map(async (asset): Promise<AdminMediaAsset> => {
    if (asset.bucket === "cms-public") {
      const publicUrl = asset.public_url || supabase.storage
        .from("cms-public")
        .getPublicUrl(asset.object_path).data.publicUrl;
      return { ...asset, public_url: publicUrl, preview_url: publicUrl };
    }

    const { data: signed } = await supabase.storage
      .from("cms-staging")
      .createSignedUrl(asset.object_path, 60 * 60);
    return { ...asset, preview_url: signed?.signedUrl ?? null };
  }));
  return {
    records,
    count,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil((count ?? 0) / pageSize)),
  };
}

export async function listPublishedMediaChoices(): Promise<PublishedMediaChoice[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("media_assets")
    .select("id,original_name,mime_type,width,height,alt_text,public_url")
    .eq("bucket", "cms-public")
    .eq("status", "published")
    .not("public_url", "is", null)
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw new Error(`Unable to load published media choices: ${error.message}`);
  return (data ?? []) as PublishedMediaChoice[];
}

export type ExecutivePanelOrderItem = {
  id: string;
  title: string;
  session_label: string;
  starts_year: number;
  ends_year: number;
  is_current: boolean;
  status: PublicationStatus;
  data: Record<string, unknown> | null;
};

function panelDisplayOrder(panel: ExecutivePanelOrderItem) {
  const value = panel.data?.displayOrder;
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : Number.MAX_SAFE_INTEGER;
}

export function orderExecutivePanelItems(panels: ExecutivePanelOrderItem[]) {
  return panels.toSorted((first, second) => {
    if (first.is_current !== second.is_current) return first.is_current ? -1 : 1;
    return panelDisplayOrder(first) - panelDisplayOrder(second)
      || second.ends_year - first.ends_year
      || second.starts_year - first.starts_year;
  });
}

export async function listExecutivePanelOrder() {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("executive_panels")
    .select("id,title,session_label,starts_year,ends_year,is_current,status,data")
    .order("ends_year", { ascending: false })
    .limit(100);
  if (error) throw new Error(`Unable to load executive panel order: ${error.message}`);
  return orderExecutivePanelItems((data ?? []) as ExecutivePanelOrderItem[]);
}
