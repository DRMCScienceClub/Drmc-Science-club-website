"use server";

import {spotRules} from "@/lib/spot-registration";
import { revalidatePath, revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin, requireRole } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getCmsResource, slugify, type CmsResource, type PublicationStatus } from "@/lib/cms/resources";
import { orderExecutivePanelItems, type ExecutivePanelOrderItem } from "@/lib/cms/admin-repository";
import { parseJsonField, validateCmsForm, type CmsFormResult } from "@/lib/cms/validation";
import { resolveInlineMediaValues } from "@/lib/media/inline-reference";
import { safeOriginalName, validateMediaBytes } from "@/lib/media/validation";
import { assignSegmentSlugs } from "@/lib/cms/segment-slugs";
import { festivalPhaseForSave,registrationRules,fixedCategoryRules,offeredCategories,registrationCategories } from "@/lib/segment-registration";
import {dhakaIsoOrNull,dhakaLocalInput} from "@/lib/dhaka-time";
import { normalizeContactPhone } from "@/lib/registration-phone";
import { approvedRoleContacts, roleContactDefinitions, type PrivateRoleContacts } from "@/lib/content/contact-phones";
import { googleMapsPlaceIdsMatch, parseGoogleMapsEmbedUrl, parseGoogleMapsLocation } from "@/lib/content/contact-map";
import { validateAchievementDate } from "@/lib/achievement-date";
import { canonicalSiteOrigin, invitationDestination, invitationTokenDigest, INVITE_LIFETIME_MINUTES } from "@/lib/auth/admin-invitations";
import { invitationKindForAccount, newInvitationChallenge } from "@/lib/auth/admin-invitation-utils";
import { mayAssignRole, mayManageAccount } from "@/lib/auth/admin-role-rules";
import { resolveLegacySchedule, validateSchedule, type ScheduleDay, type ScheduleSegment } from "@/lib/festival-schedule";
import {caSettingsSchema,defaultCaSettings} from "@/lib/campus-ambassador";

export type { CmsFormResult } from "@/lib/cms/validation";

const statusSchema = z.enum(["draft", "published", "archived"]);
const submissionStatusSchema = z.enum(["new", "in_review", "resolved", "spam", "archived"]);
const roleSchema = z.enum(["super_admin", "executive_admin", "editor"]);
const mediaMetadataSchema = z.object({
  id: z.uuid(),
  original_name: z.string().trim().min(1).max(180),
  alt_text: z.string().trim().max(240),
  caption: z.string().trim().max(500),
  credit: z.string().trim().max(240),
});
const publicContactSchema = z.object({
  institution: z.string().trim().min(2).max(160),
  clubName: z.string().trim().min(2).max(160),
  addressLine1: z.string().trim().min(2).max(180),
  addressLine2: z.string().trim().max(180),
  addressLine3: z.string().trim().max(180),
  email: z.string().trim().email().max(254),
  clubModeratorPhone: z.string().trim().max(40).refine((value) => !value || Boolean(normalizeContactPhone(value)), "Enter a Bangladesh mobile number (01XXXXXXXXX or +8801XXXXXXXXX)."),
  clubModeratorShowPublicly: z.boolean(),
  clubPresidentPhone: z.string().trim().max(40).refine((value) => !value || Boolean(normalizeContactPhone(value)), "Enter a Bangladesh mobile number (01XXXXXXXXX or +8801XXXXXXXXX)."),
  clubPresidentShowPublicly: z.boolean(),
  webDevelopmentSecretaryPhone: z.string().trim().max(40).refine((value) => !value || Boolean(normalizeContactPhone(value)), "Enter a Bangladesh mobile number (01XXXXXXXXX or +8801XXXXXXXXX)."),
  webDevelopmentSecretaryShowPublicly: z.boolean(),
  officeHours: z.string().trim().min(2).max(180),
  mapUrl: z.string().trim().max(1000).refine((value) => !value || Boolean(parseGoogleMapsLocation(value)), "Enter a secure Google Maps URL, or leave this blank."),
  mapEmbedUrl: z.string().trim().max(6000).refine((value) => !value || Boolean(parseGoogleMapsEmbedUrl(value)), "Paste a Google Maps ‘Share → Embed a map’ URL, not iframe HTML."),
  facebookUrl: z.url().max(1000),
  facebookHandle: z.string().trim().min(1).max(100),
  instagramUrl: z.url().max(1000),
  instagramHandle: z.string().trim().min(1).max(100),
}).superRefine((settings, context) => {
  if (settings.mapUrl && settings.mapEmbedUrl && googleMapsPlaceIdsMatch(settings.mapUrl, settings.mapEmbedUrl) === false) {
    context.addIssue({ code: "custom", path: ["mapEmbedUrl"], message: "The embed and external link identify different Google Maps places. Copy both from the same listing." });
  }
});

export type ContactSettingsFormResult = {
  ok?: boolean;
  message?: string;
  fieldErrors?: Record<string, string[]>;
};

export type InviteAdministratorFormState = {
  ok?: boolean;
  message?: string;
  fieldErrors?: Record<string, string[]>;
};

const inviteAdministratorSchema = z.object({
  display_name: z.string().trim().min(2, "Enter the administrator's name.").max(120),
  email: z.string().trim().toLowerCase().email("Enter a valid email address.").max(254),
  role: z.preprocess((value) => value === "contributor" ? "editor" : value, roleSchema),
});

function nullable(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function numberOrNull(value: unknown) {
  if (typeof value !== "string" || !value) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function isoOrNull(value: unknown) {
  return dhakaIsoOrNull(value);
}

function imageValue(current: unknown, url: unknown, title: string) {
  const existing = current && typeof current === "object" ? current as Record<string, unknown> : {};
  return {
    ...existing,
    src: typeof url === "string" ? (nullable(url) ?? "/images/brand/drmc-science-club-logo.png")
      : existing.src ?? "/images/brand/drmc-science-club-logo.png",
    alt: existing.alt ?? title,
    width: existing.width ?? 1600,
    height: existing.height ?? 900,
  };
}

function publicLink(label: string, url: unknown, options: { external?: boolean; download?: boolean } = {}) {
  const href = nullable(url);
  return href ? { label, href, ...options } : undefined;
}

function publicDataFor(
  resource: CmsResource,
  values: Record<string, unknown>,
  existingData: Record<string, unknown>,
  recordId?: string,
) {
  const suppliedData = parseJsonField(values.data_json, existingData);
  const data = suppliedData && typeof suppliedData === "object" && !Array.isArray(suppliedData)
    ? { ...(suppliedData as Record<string, unknown>) }
    : { ...existingData };
  const title = String(values.title);
  const slug = String(values.slug);
  const summary = String(values.summary ?? "");
  const coverUrl = values.cover_image_url;

  switch (resource.key) {
    case "festivals": {
      const startsAt = isoOrNull(values.starts_at);
      const endsAt = isoOrNull(values.ends_at);
      const year = numberOrNull(values.festival_year) ?? new Date().getFullYear();
      return {
        ...data,
        slug,
        title,
        shortTitle: data.shortTitle ?? title,
        year,
        edition: String(values.edition ?? ""),
        theme: data.theme ?? "Science, discovery, and innovation",
        summary,
        description: Array.isArray(data.description) ? data.description : [summary],
        startDate: startsAt ? dhakaLocalInput(startsAt).slice(0, 10) : data.startDate ?? "",
        endDate: endsAt ? dhakaLocalInput(endsAt).slice(0, 10) : data.endDate ?? "",
        dateLabel: data.dateLabel ?? String(year),
        venue: String(values.venue ?? ""),
        venueAddress: data.venueAddress ?? String(values.venue ?? ""),
        status: festivalPhaseForSave(values.festival_phase ?? data.status),
        recordStatus: data.recordStatus ?? "prototype",
        featured: Boolean(values.is_featured),
        coverImage: imageValue(data.coverImage, coverUrl, title),
        registration: {
          ...(data.registration && typeof data.registration === "object" ? data.registration as object : {}),
          status: String(values.registration_status ?? "not-required"),
          opensAt: isoOrNull(values.registration_opens_at) ?? undefined,
          closesAt: isoOrNull(values.registration_closes_at) ?? undefined,
          label: (data.registration as Record<string, unknown> | undefined)?.label ?? "Registration",
          note: (data.registration as Record<string, unknown> | undefined)?.note ?? "Check the official club channels for updates.",
        },
        segments: parseJsonField(values.segments_json, data.segments ?? []),
        campusAmbassador: caSettingsSchema.parse(parseJsonField(values.campus_ambassador_json, data.campusAmbassador ?? defaultCaSettings)),
        schedule: parseJsonField(values.schedule_json, data.schedule ?? []),
        results: existingData.results ?? [],
        resultsManaged: existingData.resultsManaged ?? !existingData.results,
        resultsNote: data.resultsNote ?? "Results will be published after official verification.",
        sponsors: parseJsonField(values.sponsors_json, data.sponsors ?? []),
        partners: parseJsonField(values.partners_json, data.partners ?? []),
        gallery: Array.isArray(data.gallery) ? data.gallery : [],
        brochure: publicLink("Download brochure", values.brochure_url, { download: true }),
        rulebook: publicLink("Download rulebook", values.rulebook_url, { download: true }),
      };
    }
    case "activities": {
      const startsAt = isoOrNull(values.starts_at);
      return {
        ...data,
        slug,
        title,
        category: String(values.category ?? "Workshop"),
        status: String(values.event_status ?? "completed"),
        recordStatus: data.recordStatus ?? "prototype",
        featured: Boolean(values.is_featured),
        date: startsAt?.slice(0, 10) ?? data.date ?? new Date().toISOString().slice(0, 10),
        endDate: isoOrNull(values.ends_at)?.slice(0, 10) ?? data.endDate,
        dateLabel: data.dateLabel ?? startsAt?.slice(0, 10) ?? "Date to be announced",
        location: String(values.location ?? ""),
        excerpt: summary,
        body: Array.isArray(data.body) ? data.body : [summary],
        image: imageValue(data.image, coverUrl, title),
        gallery: Array.isArray(data.gallery) ? data.gallery : [],
        tags: Array.isArray(data.tags) ? data.tags : [],
        organizers: Array.isArray(data.organizers) ? data.organizers : ["DRMC Science Club"],
        highlights: Array.isArray(data.highlights) ? data.highlights : [],
        registration: publicLink(String(values.registration_label || "Register now"), values.registration_url, { external: true }),
        externalLinks: Array.isArray(data.externalLinks) ? data.externalLinks : [],
        organizerContacts: Array.isArray(data.organizerContacts) ? data.organizerContacts : [],
      };
    }
    case "achievements":
      return {
        ...data,
        id: recordId ?? data.id ?? slug,
        recipients: String(values.recipients ?? "").split(",").map((name) => name.trim()).filter(Boolean),
        award: title,
        competition: String(values.competition ?? ""),
        year: numberOrNull(values.achievement_year) ?? undefined,
        month: numberOrNull(values.achievement_month) ?? undefined,
        day: numberOrNull(values.achievement_day) ?? undefined,
        displayOrder: numberOrNull(values.display_order) ?? undefined,
        details: Array.isArray(data.details) ? data.details : [summary],
        image: imageValue(data.image, coverUrl, title),
        gallery: Array.isArray(data.gallery) ? data.gallery : [],
        certificate: publicLink("View certificate or evidence", values.certificate_url, { download: true }),
        externalNews: publicLink("Read related coverage", values.external_news_url, { external: true }),
        externalVideo: publicLink("Watch related video", values.external_video_url, { external: true }),
        sourceOrder: typeof data.sourceOrder === "number" ? data.sourceOrder : Date.now(),
      };
    case "magazines": {
      const year = numberOrNull(values.publication_year) ?? new Date().getFullYear();
      return {
        ...data,
        year,
        slug,
        title,
        subtitle: data.subtitle ?? "DRMC Science Club annual magazine",
        volume: String(values.volume ?? ""),
        publishedAt: data.publishedAt ?? `${year}-01-01`,
        pages: typeof data.pages === "number" ? data.pages : 0,
        description: summary,
        highlights: Array.isArray(data.highlights) ? data.highlights : [],
        coverImage: imageValue(data.coverImage, coverUrl, title),
        featured: Boolean(values.is_featured),
      };
    }
    case "executives": {
      const startsYear = numberOrNull(values.starts_year) ?? new Date().getFullYear();
      const endsYear = numberOrNull(values.ends_year) ?? startsYear + 1;
      return {
        ...data,
        session: String(values.session_label ?? `${startsYear}–${endsYear}`),
        startYear: startsYear,
        endYear: endsYear,
        displayOrder: numberOrNull(values.display_order) ?? (typeof data.displayOrder === "number" ? data.displayOrder : undefined),
        isCurrent: Boolean(values.is_current),
        recordStatus: data.recordStatus ?? "official-document",
        title,
        summary,
        groupImage: imageValue(data.groupImage, coverUrl, title),
      };
    }
    default:
      return data;
  }
}

function baseRow(
  resource: CmsResource,
  values: Record<string, unknown>,
  data: Record<string, unknown>,
  userId: string,
  existing: boolean,
  existingPublishedAt: string | null,
) {
  const status = values.status as PublicationStatus;
  const row: Record<string, unknown> = {
    title: values.title,
    slug: values.slug,
    status,
    is_featured: Boolean(values.is_featured),
    updated_by: userId,
    published_at: status === "published" ? existingPublishedAt ?? new Date().toISOString() : null,
    archived_at: status === "archived" ? new Date().toISOString() : null,
  };
  if (!existing) row.created_by = userId;

  if (resource.key !== "notifications") {
    row.summary = values.summary;
    row.cover_image_url = nullable(values.cover_image_url);
    row.data = data;
  }

  switch (resource.key) {
    case "festivals":
      Object.assign(row, {
        edition: values.edition,
        festival_year: numberOrNull(values.festival_year),
        starts_at: isoOrNull(values.starts_at),
        ends_at: isoOrNull(values.ends_at),
        venue: values.venue,
        registration_status: values.registration_status,
      });
      break;
    case "activities":
      Object.assign(row, {
        category: values.category,
        event_status: values.event_status,
        starts_at: isoOrNull(values.starts_at),
        ends_at: isoOrNull(values.ends_at),
        location: values.location,
      });
      break;
    case "achievements":
      Object.assign(row, {
        recipients: String(values.recipients ?? "").split(",").map((name) => name.trim()).filter(Boolean),
        competition: values.competition,
        achievement_year: numberOrNull(values.achievement_year),
        achievement_month: numberOrNull(values.achievement_month),
        achievement_day: numberOrNull(values.achievement_day),
        display_order: numberOrNull(values.display_order),
      });
      break;
    case "magazines":
      Object.assign(row, {
        publication_year: numberOrNull(values.publication_year),
        volume: values.volume,
      });
      break;
    case "executives":
      Object.assign(row, {
        session_label: values.session_label,
        starts_year: numberOrNull(values.starts_year),
        ends_year: numberOrNull(values.ends_year),
        is_current: Boolean(values.is_current),
      });
      break;
    case "notifications":
      Object.assign(row, {
        message: values.message,
        tone: values.tone,
        starts_at: isoOrNull(values.starts_at) ?? new Date().toISOString(),
        ends_at: isoOrNull(values.ends_at),
        link_label: nullable(values.link_label),
        link_url: nullable(values.link_url),
      });
      break;
  }
  return row;
}

async function syncFestivalRelations(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  festivalId: string,
  values: Record<string, unknown>,
  deleteRemovedSegmentRegistrations = false,
  removedSegmentSlugs: string[] = [],
) {
  // All active editorial roles synchronize the relational programme tables.

  const segments = parseJsonField(values.segments_json, []) as Array<Record<string, unknown>>;
  const schedule = parseJsonField(values.schedule_json, []) as Array<Record<string, unknown>>;
  const sponsors = parseJsonField(values.sponsors_json, []) as Array<Record<string, unknown>>;
  const partners = parseJsonField(values.partners_json, []) as Array<Record<string, unknown>>;

  const { data: previousSchedule, error: scheduleReadError } = await supabase
    .from("festival_schedule_items").select("id").eq("festival_id", festivalId);
  if (scheduleReadError) throw new Error("Cannot read existing schedule entries.");
  await supabase.from("festival_organizations").delete().eq("festival_id", festivalId);
  const {data:previous,error:readError}=await supabase.from("festival_segments").select("id,slug").eq("festival_id",festivalId);
  if(readError)throw new Error("Cannot read existing segments.");
  const kept=new Set(segments.map(segment=>String(segment.slug)));
  const removed=previous.filter(segment=>!kept.has(segment.slug)).map(segment=>segment.id);
  if(removed.length || removedSegmentSlugs.length){
    const {error}=await supabase.rpc("remove_festival_segments",{
      p_festival_id:festivalId,
      p_segment_ids:removed,
      p_segment_slugs:removedSegmentSlugs,
      p_delete_registrations:deleteRemovedSegmentRegistrations,
    });
    if(error)throw new Error(error.code === "42501"
      ? "Only a super admin can delete registrations while removing a segment. Choose to keep the registrations instead."
      : `Cannot remove obsolete segments: ${error.message}`);
  }

  if (Array.isArray(segments) && segments.length) {
    const { error } = await supabase.from("festival_segments").upsert(
      segments.map((segment, index) => ({
        ...(typeof segment.id === "string" && segment.id ? { id: segment.id } : {}),
        festival_id: festivalId,
        slug: slugify(String(segment.slug ?? segment.title ?? `segment-${index + 1}`)),
        title: String(segment.title ?? `Segment ${index + 1}`),
        category: String(segment.category ?? ""),
        summary: String(segment.summary ?? ""),
        eligibility: String(segment.eligibility ?? ""),
        team_size: String(segment.teamSize ?? ""),
        fee: String(segment.fee ?? ""),
        sort_order: index,
      })), {onConflict:"festival_id,slug"},
    );
    if (error) throw new Error(`Festival segments could not be synchronized: ${error.message}`);
  }

  const scheduleRows = Array.isArray(schedule)
    ? schedule.flatMap((day) => {
        const items = Array.isArray(day.items) ? day.items as Array<Record<string, unknown>> : [];
        return items.map((item) => ({
          festival_id: festivalId,
          segment_id: item.segmentId || null,
          schedule_date: String(day.date),
          time_label: String(item.time ?? "Time to be announced"),
          title: String(item.title ?? "Programme item"),
          description: String(item.description ?? ""),
          venue: String(item.venue ?? ""),
          start_at: item.startAt || null,
          end_at: item.endAt || null,
          span_kind: item.kind === "continuous" ? "continuous" : "session",
        }));
      }).map((item, index) => ({ ...item, sort_order: index }))
    : [];
  if (scheduleRows.length) {
    const { error } = await supabase.from("festival_schedule_items").insert(scheduleRows);
    if (error) throw new Error(`Festival schedule could not be synchronized: ${error.message}`);
  }
  if (previousSchedule?.length) {
    const { error } = await supabase.from("festival_schedule_items").delete().eq("festival_id", festivalId)
      .in("id", previousSchedule.map(item => item.id));
    if (error) throw new Error("Old schedule entries could not be replaced; retry this save.");
  }

  for (const [kind, organizations] of [["sponsor", sponsors], ["partner", partners]] as const) {
    if (!Array.isArray(organizations)) continue;
    for (const [index, organization] of organizations.entries()) {
      const name = String(organization.name ?? "").trim();
      if (!name) continue;
      const logo = organization.logo && typeof organization.logo === "object"
        ? organization.logo as Record<string, unknown>
        : null;
      const { data: org, error: orgError } = await supabase
        .from("organizations")
        .upsert({
          name,
          slug: slugify(name),
          website_url: nullable(organization.href),
          logo_url: nullable(logo?.src),
          logo_alt: String(logo?.alt ?? `${name} logo`),
        }, { onConflict: "slug" })
        .select("id")
        .single();
      if (orgError) throw new Error(`Organization ${name} could not be saved: ${orgError.message}`);
      const { error: joinError } = await supabase.from("festival_organizations").insert({
        festival_id: festivalId,
        organization_id: org.id,
        kind,
        role_label: String(organization.role ?? (kind === "sponsor" ? "Sponsor" : "Partner")),
        sort_order: index,
      });
      if (joinError) throw new Error(`Organization ${name} could not be linked: ${joinError.message}`);
    }
  }
}

function invalidateResource(resource: CmsResource, slug?: string) {
  revalidateTag(`content:${resource.table}`, resource.key === "festivals" || resource.key === "achievements" ? { expire: 0 } : "max");
  revalidatePath(`/admin/${resource.key}`);
  revalidatePath("/admin");
  revalidatePath("/");
  if (resource.key === "festivals" || resource.key === "magazines" || resource.key === "executives") revalidatePath("/about");
  if (resource.key === "festivals") revalidatePath("/festivals");
  if (resource.key === "magazines") revalidatePath("/magazines");
  if (resource.key === "activities") revalidatePath("/activities");
  if (resource.key === "achievements") revalidatePath("/achievements");
  if (resource.key === "achievements") revalidatePath("/sitemap.xml");
  if (resource.key === "executives") revalidatePath("/executives");
  if (resource.publicBasePath) {
    revalidatePath(resource.publicBasePath);
    if (slug) revalidatePath(`${resource.publicBasePath}/${slug}`);
  }
}

export async function saveCmsRecordAction(
  _previousState: CmsFormResult,
  formData: FormData,
): Promise<CmsFormResult> {
  const resource = getCmsResource(String(formData.get("resource") ?? ""));
  if (!resource) return { ok: false, message: "Unknown content type." };

  const identity = await requireAdmin(`/admin/${resource.key}`);
  const validation = validateCmsForm(resource, formData);
  if (!validation.success) {
    return {
      ok: false,
      message: "Please correct the highlighted fields.",
      fieldErrors: z.flattenError(validation.error).fieldErrors as Record<string, string[]>,
    };
  }

  const values = validation.data;
  if (resource.key === "achievements") {
    const id = String(values.id ?? "");
    const status = String(values.status);
    const supabase = await createSupabaseServerClient();
    const { data: existing, error } = id
      ? await supabase.from("achievements").select("status,historical_year_unknown").eq("id", id).maybeSingle()
      : { data: null, error: null };
    if (error) return { ok: false, message: "The existing achievement could not be checked." };
    const requireYear = status === "published" && !existing?.historical_year_unknown;
    const dateErrors = validateAchievementDate(
      String(values.achievement_year ?? ""), String(values.achievement_month ?? ""),
      String(values.achievement_day ?? ""), requireYear,
    );
    if (Object.keys(dateErrors).length) return { ok: false, message: "Please correct the achievement date.", fieldErrors: dateErrors };
    const order = String(values.display_order ?? "");
    if (order && (!Number.isSafeInteger(Number(order)) || Number(order) > 2147483647)) {
      return { ok: false, message: "Enter a display order from 0 to 2147483647.", fieldErrors: { display_order: ["Enter a whole number from 0 to 2147483647."] } };
    }
  }
  if(resource.key==="festivals") {
    const caSettings=caSettingsSchema.safeParse(parseJsonField(values.campus_ambassador_json,defaultCaSettings));
    if(!caSettings.success) return {ok:false,message:"Check the Campus Ambassador settings and rewards.",fieldErrors:{campus_ambassador_json:[caSettings.error.issues[0]?.message??"Invalid Campus Ambassador settings."]}};
    const opens=isoOrNull(values.registration_opens_at);
    const closes=isoOrNull(values.registration_closes_at);
    if(opens && closes && closes<=opens) {
      const message="Registration must close after it opens (Asia/Dhaka time).";
      return {ok:false,message,fieldErrors:{registration_closes_at:[message]}};
    }
  }
  if (resource.key === "festivals" && values.segments_json) {
    const parsed = z.array(z.looseObject({
      id: z.uuid().optional(),
      title: z.string().trim().min(1),
      slug: z.string().optional(),
      instructions: z.string().max(20000).optional(),
      spotEnabled:z.boolean().optional(), spotFee:z.number().int().min(0).max(1000000).optional(),
      spotMode:z.enum(["individual","team"]).optional(),
      registrationMode:z.string().optional(),registrationKind:z.string().optional(),
      minMembers:z.number().optional(),maxMembers:z.number().optional(),
      sameInstitution:z.boolean().optional(),allowMixedClasses:z.boolean().optional(),
      eligibleClasses:z.array(z.string()).optional(),
      categoryRules:z.array(z.object({name:z.enum(registrationCategories),classes:z.array(z.string())})).optional(),
    })).safeParse(parseJsonField(values.segments_json, null));
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const index = typeof issue?.path[0] === "number" ? issue.path[0] : 0;
      const field = typeof issue?.path[1] === "string" ? issue.path[1] : "title";
      const message = `Segment ${index + 1} (${field}): ${field === "title" ? "Enter a title or remove this segment." : issue?.message ?? "Check this field."}`;
      return { ok: false, message, fieldErrors: { segments_json: [message] } };
    }
    const normalizedSegments=parsed.data.map(segment=>{
      const categoryRules=fixedCategoryRules(offeredCategories(segment));
      const sharedFee = segment.spotEnabled && !segment.olympiadSection && typeof segment.spotFee==="number"
        ? segment.spotFee===0?"Free":String(segment.spotFee)
        : segment.fee;
      return {...segment,fee:sharedFee,registrationKind:segment.registrationKind==="project-display"?"project-display":"standard",
        categoryRules,eligibleClasses:[...new Set(categoryRules.flatMap(rule=>rule.classes))]};
    });
    for(const [index, segment] of normalizedSegments.entries()) {
      if(segment.spotEnabled && !spotRules(segment)) {
        const message=`Segment ${index+1} (spotEnabled): Check the registration mode, team limits, categories and desk fee for “${segment.title}”. Publish Olympiads and enable choices before opening their QR.`;
        return {ok:false,message,fieldErrors:{segments_json:[message]}};
      }
      if(segment.registrationMode && segment.registrationMode!=="closed" && !registrationRules({
        registrationMode:segment.registrationMode,minMembers:segment.minMembers,maxMembers:segment.maxMembers,sameInstitution:segment.sameInstitution,
        registrationKind:segment.registrationKind,eligibleClasses:segment.eligibleClasses,categoryRules:segment.categoryRules,allowMixedClasses:segment.allowMixedClasses
      })) {
        const message=`Segment ${index + 1} (registrationMode): Check registration mode, member limits and offered categories for “${segment.title}”.`;
        return {ok:false,message,fieldErrors:{segments_json:[message]}};
      }
    }
    values.segments_json = JSON.stringify(assignSegmentSlugs(normalizedSegments));
    const rawSchedule = z.array(z.looseObject({
      date: z.string(), label: z.string().optional(),
      items: z.array(z.looseObject({
        id: z.string().optional(), segmentId: z.string().optional(), segmentSlug: z.string().optional(),
        title: z.string().optional(), description: z.string().optional(), venue: z.string().optional(),
        time: z.string().optional(), startAt: z.string().optional(), endAt: z.string().optional(),
        kind: z.enum(["session", "continuous"]).optional(), needsReview: z.boolean().optional(),
      })).max(500),
    })).max(366).safeParse(parseJsonField(values.schedule_json, null));
    if (!rawSchedule.success) return { ok: false, message: "The schedule is invalid.", fieldErrors: { schedule_json: ["Check the schedule days and entries."] } };
    const schedule = resolveLegacySchedule(rawSchedule.data.map(day => ({ ...day, label: day.label ?? day.date,
      items: day.items.map(item => ({ ...item, title: item.title ?? "" })) })) as ScheduleDay[], normalizedSegments as ScheduleSegment[]);
    const scheduleErrors = validateSchedule(schedule, normalizedSegments as ScheduleSegment[]);
    if (scheduleErrors.length) return { ok: false, message: "Please correct the schedule.", fieldErrors: { schedule_json: scheduleErrors } };
    values.schedule_json = JSON.stringify(schedule.map(day => ({ ...day, items: day.items.map(item => {
      const segment = normalizedSegments.find(value => value.id === item.segmentId);
      const startAt = dhakaIsoOrNull(item.startAt);
      const endAt = dhakaIsoOrNull(item.endAt);
      return { ...item, segmentSlug: segment?.slug ?? item.segmentSlug ?? "", title: segment?.title ?? item.title,
        startAt: startAt ?? "", endAt: endAt ?? "", time: startAt ? dhakaLocalInput(startAt).slice(11, 16) : item.time || "Time to be announced" };
    }) })));
  }
  const requestedStatus = values.status as PublicationStatus;
  if (resource.key === "festivals" && Boolean(values.is_featured) && requestedStatus !== "published") {
    return { ok: false, message: "Publish the festival before featuring it on the homepage." };
  }

  // A draft is editorial work, not the panel currently representing the club.
  // Keeping this false also avoids colliding with the single active current panel.
  if (resource.key === "executives" && requestedStatus !== "published") {
    values.is_current = false;
  }

  const supabase = await createSupabaseServerClient();
  if (requestedStatus === "published") {
    try {
      Object.assign(values, await resolveInlineMediaValues(values, supabase, identity.id));
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : "Uploaded media could not be published." };
    }
  }
  const id = typeof values.id === "string" && values.id ? values.id : null;
  const segmentRemovalDecision = String(formData.get("segmentRemovalDecision") ?? "");
  let existingData: Record<string, unknown> = {};
  let existingPublishedAt: string | null = null;
  let existingSlug: string | null = null;
  if (id && resource.key !== "notifications") {
    const { data: existing, error } = await supabase
      .from(resource.table)
      .select("data,published_at,slug")
      .eq("id", id)
      .maybeSingle();
    if (error) return { ok: false, message: `The record could not be loaded: ${error.message}` };
    if (existing?.data && typeof existing.data === "object") existingData = existing.data as Record<string, unknown>;
    if (typeof existing?.published_at === "string") existingPublishedAt = existing.published_at;
    if (typeof existing?.slug === "string") existingSlug = existing.slug;
  } else if (id) {
    const { data: existing, error } = await supabase
      .from(resource.table)
      .select("published_at")
      .eq("id", id)
      .maybeSingle();
    if (error) return { ok: false, message: `The record could not be loaded: ${error.message}` };
    if (typeof existing?.published_at === "string") existingPublishedAt = existing.published_at;
  }

  let deleteRemovedSegmentRegistrations = false;
  if (resource.key === "festivals" && id) {
    const submittedSegments = parseJsonField(values.segments_json, []) as Array<Record<string, unknown>>;
    const { data: existingSegments, error: segmentsReadError } = await supabase
      .from("festival_segments").select("id,slug,title").eq("festival_id", id);
    if (segmentsReadError) return { ok: false, message: "Existing festival segments could not be checked before saving." };
    const keptSlugs = new Set(submittedSegments.map((segment) => String(segment.slug ?? "")));
    const previousBySlug = new Map<string, { title: string }>();
    const legacySegments = Array.isArray(existingData.segments) ? existingData.segments as Array<Record<string, unknown>> : [];
    for (const segment of legacySegments) {
      const slug = String(segment.slug ?? "").trim();
      if (slug && !keptSlugs.has(slug)) previousBySlug.set(slug, { title: String(segment.title ?? slug) });
    }
    for (const segment of existingSegments ?? []) {
      if (!keptSlugs.has(segment.slug)) previousBySlug.set(segment.slug, { title: segment.title });
    }
    const removedSegments = [...previousBySlug.entries()].map(([slug, segment]) => ({ slug, ...segment }));
    const affected = [] as Array<{ slug: string; title: string; registrations: number }>;
    for (const segment of removedSegments) {
      const { count, error } = await supabase.from("festival_registrations")
        .select("id", { count: "exact", head: true }).eq("festival_id", id).eq("segment_slug", segment.slug);
      if (error) return { ok: false, message: "Registrations linked to a removed segment could not be checked. No segment changes were saved." };
      if ((count ?? 0) > 0) affected.push({ slug: segment.slug, title: segment.title, registrations: count ?? 0 });
    }
    if (affected.length && !["keep", "delete"].includes(segmentRemovalDecision)) {
      const total = affected.reduce((sum, segment) => sum + segment.registrations, 0);
      return {
        ok: false,
        message: `${total} registration${total === 1 ? " is" : "s are"} linked to segment${affected.length === 1 ? "" : "s"} being removed. Choose whether to keep or deliberately delete them.`,
        segmentRemoval: affected,
      };
    }
    if (segmentRemovalDecision === "delete" && identity.role !== "super_admin") {
      return { ok: false, message: "Only a super admin can delete registrations. You can remove the segment and keep its registrations." };
    }
    deleteRemovedSegmentRegistrations = segmentRemovalDecision === "delete";
  }

  const publicData = publicDataFor(resource, values, existingData, id ?? undefined);
  const row = baseRow(resource, values, publicData, identity.id, Boolean(id), existingPublishedAt);

  let savedId = id;
  if (id) {
    const { error } = await supabase.from(resource.table).update(row).eq("id", id);
    if (error) {
      const message = resource.key === "executives" && error.code === "23505" && Boolean(values.is_current)
        ? "Another executive panel is already marked as current. Uncheck Current panel, or update the existing current panel first."
        : `The ${resource.singular} could not be saved: ${error.message}`;
      return { ok: false, message };
    }
  } else {
    const { data, error } = await supabase.from(resource.table).insert(row).select("id").single();
    if (error) {
      const message = resource.key === "executives" && error.code === "23505" && Boolean(values.is_current)
        ? "Another executive panel is already marked as current. Save this panel as a draft, or update the existing current panel first."
        : `The ${resource.singular} could not be created: ${error.message}`;
      return { ok: false, message };
    }
    savedId = data.id;
  }

  if (resource.key === "festivals" && savedId) {
    try {
      const submittedSegments = parseJsonField(values.segments_json, []) as Array<Record<string, unknown>>;
      const keptSlugs = new Set(submittedSegments.map((segment) => String(segment.slug ?? "")));
      const previousSlugs = new Set<string>();
      if (Array.isArray(existingData.segments)) {
        for (const segment of existingData.segments as Array<Record<string, unknown>>) {
          const slug = String(segment.slug ?? "").trim();
          if (slug && !keptSlugs.has(slug)) previousSlugs.add(slug);
        }
      }
      await syncFestivalRelations(supabase, savedId, values, deleteRemovedSegmentRegistrations, [...previousSlugs]);
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : "Festival relationships could not be synchronized." };
    }
  }

  if (resource.key === "festivals" && Boolean(values.is_featured)) {
    const { error: featuredError } = await supabase.from("festivals").update({ is_featured: false }).neq("slug", String(values.slug));
    if (featuredError) return { ok: false, message: "Festival saved, but the featured selection could not be updated. Please retry." };
  }

  invalidateResource(resource, String(values.slug));
  if (resource.key === "achievements" && existingSlug && existingSlug !== String(values.slug)) {
    revalidatePath(`/achievements/${existingSlug}`);
  }
  redirect(`/admin/${resource.key}?saved=1`);
}

export async function changePublicationStatusAction(formData: FormData) {
  const resource = getCmsResource(String(formData.get("resource") ?? ""));
  const id = String(formData.get("id") ?? "");
  const status = statusSchema.safeParse(formData.get("status"));
  if (!resource || !z.uuid().safeParse(id).success || !status.success) throw new Error("Invalid publication request.");

  const identity = await requireAdmin(`/admin/${resource.key}`);
  const supabase = await createSupabaseServerClient();
  const { data: current, error: readError } = await supabase.from(resource.table)
    .select("*").eq("id", id).single();
  if (readError || !current) throw new Error("The record could not be loaded for publication.");
  if (resource.key === "achievements" && status.data === "published" &&
      !current.achievement_year && !current.historical_year_unknown) {
    throw new Error("Enter a year in the achievement editor before publishing this record.");
  }
  const mediaValues: Record<string, unknown> = {
    data_json: current.data ? JSON.stringify(current.data) : "",
  };
  for (const key of ["cover_image_url", "brochure_url", "rulebook_url", "certificate_url"]) {
    if (key in current) mediaValues[key] = current[key];
  }
  const resolvedMedia = status.data === "published"
    ? await resolveInlineMediaValues(mediaValues, supabase, identity.id)
    : mediaValues;
  const mediaChanges: Record<string, unknown> = {};
  if (status.data === "published") {
    if (resolvedMedia.data_json !== mediaValues.data_json && typeof resolvedMedia.data_json === "string") {
      mediaChanges.data = JSON.parse(resolvedMedia.data_json);
    }
    for (const key of ["cover_image_url", "brochure_url", "rulebook_url", "certificate_url"]) {
      if (resolvedMedia[key] !== mediaValues[key]) mediaChanges[key] = resolvedMedia[key];
    }
  }
  const { error } = await supabase.from(resource.table).update({
    ...mediaChanges,
    status: status.data,
    published_at: status.data === "published" ? new Date().toISOString() : current?.published_at??null,
    archived_at: status.data === "archived" ? new Date().toISOString() : null,
    updated_by: identity.id,
  }).eq("id", id);
  if (error) throw new Error(`Publication status could not be changed: ${error.message}`);
  if (resource.key === "festivals" && mediaChanges.data) {
    const data = mediaChanges.data as Record<string, unknown>;
    const previousData = current.data && typeof current.data === "object" ? current.data as Record<string, unknown> : {};
    for (const group of ["sponsors", "partners"]) {
      const organizations = Array.isArray(data[group]) ? data[group] as Array<Record<string, unknown>> : [];
      const previousOrganizations = Array.isArray(previousData[group]) ? previousData[group] as Array<Record<string, unknown>> : [];
      for (const [index, organization] of organizations.entries()) {
        const logo = organization.logo as Record<string, unknown> | undefined;
        const previousLogo = previousOrganizations[index]?.logo as Record<string, unknown> | undefined;
        if (!logo || typeof logo.src !== "string" || logo.src === previousLogo?.src) continue;
        const { error: organizationError } = await supabase.from("organizations")
          .update({ logo_url: logo.src })
          .eq("slug", slugify(String(organization.name ?? "")));
        if (organizationError) throw new Error(`Festival published, but an organization logo could not be updated: ${organizationError.message}`);
      }
    }
  }
  invalidateResource(resource, current?.slug);
}

export async function moveExecutivePanelAction(formData: FormData) {
  const identity = await requireRole(["super_admin", "editor"], "/admin/executives");
  const id = String(formData.get("id") ?? "");
  const direction = z.enum(["up", "down"]).safeParse(formData.get("direction"));
  if (!z.uuid().safeParse(id).success || !direction.success) {
    throw new Error("Invalid executive panel ordering request.");
  }

  const supabase = await createSupabaseServerClient();
  const { data, error: readError } = await supabase
    .from("executive_panels")
    .select("id,title,session_label,starts_year,ends_year,is_current,status,data")
    .limit(100);
  if (readError) throw new Error(`Executive panels could not be loaded: ${readError.message}`);

  const panels = orderExecutivePanelItems((data ?? []) as ExecutivePanelOrderItem[]);
  const currentIndex = panels.findIndex((panel) => panel.id === id);
  if (currentIndex < 0) throw new Error("Executive panel not found.");
  if (panels[currentIndex].is_current) {
    revalidatePath("/admin/executives");
    return;
  }

  const nextIndex = direction.data === "up" ? currentIndex - 1 : currentIndex + 1;
  const firstMovableIndex = panels[0]?.is_current ? 1 : 0;
  if (nextIndex < firstMovableIndex || nextIndex >= panels.length) {
    revalidatePath("/admin/executives");
    return;
  }

  [panels[currentIndex], panels[nextIndex]] = [panels[nextIndex], panels[currentIndex]];
  for (const [index, panel] of panels.entries()) {
    const existingData = panel.data && typeof panel.data === "object" ? panel.data : {};
    const { error } = await supabase.from("executive_panels").update({
      data: { ...existingData, displayOrder: index },
      updated_by: identity.id,
    }).eq("id", panel.id);
    if (error) throw new Error(`Executive panel order could not be saved: ${error.message}`);
  }

  revalidateTag("content:executive_panels", "max");
  revalidatePath("/admin/executives");
  revalidatePath("/executives");
  revalidatePath("/");
}

export type CmsDeleteResult = {ok:boolean;message:string;blocked?:boolean};
export async function deleteCmsRecordAction(_previous:CmsDeleteResult,formData: FormData):Promise<CmsDeleteResult> {
  const resource = getCmsResource(String(formData.get("resource") ?? ""));
  const id = String(formData.get("id") ?? "");
  if (!resource || !z.uuid().safeParse(id).success) return {ok:false,message:"Invalid delete request."};
  await requireRole(["super_admin"], `/admin/${resource.key}`);
  const supabase = await createSupabaseServerClient();
  if(resource.key==="festivals") {
    const {count,error:countError}=await supabase.from("festival_registrations")
      .select("id",{count:"exact",head:true}).eq("festival_id",id);
    if(countError) return {ok:false,message:"Could not check this festival's participant registrations. Please retry."};
    if(count && count>0) return {ok:false,blocked:true,message:`This festival has ${count} participant registration${count===1?"":"s"}. Delete those registrations in Participants first, or archive the festival to remove it from the public site.`};
  }
  const {data,error}=await supabase.from(resource.table).delete().eq("id",id).select("slug").maybeSingle();
  if((error?.code==="23503" || error?.code==="23001") && resource.key==="festivals")
    return {ok:false,blocked:true,message:"This festival still has linked participant registrations. Delete those registrations in Participants first, or archive the festival."};
  if(error) return {ok:false,message:`The ${resource.singular} could not be deleted: ${error.message}`};
  if(!data) return {ok:false,message:`This ${resource.singular} is already gone. Refresh the list.`};
  invalidateResource(resource,data.slug);
  return {ok:true,message:`${resource.singular} deleted.`};
}

export async function updateSubmissionStatusAction(formData: FormData) {
  await requireRole(["super_admin", "editor"], "/admin/submissions");
  const kind = formData.get("kind") === "join" ? "join" : "contact";
  const table = kind === "join" ? "join_submissions" : "contact_submissions";
  const id = String(formData.get("id") ?? "");
  const status = submissionStatusSchema.safeParse(formData.get("status"));
  const notes = String(formData.get("admin_notes") ?? "").trim().slice(0, 5000);
  if (!z.uuid().safeParse(id).success || !status.success) throw new Error("Invalid submission update.");
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from(table).update({ status: status.data, admin_notes: notes }).eq("id", id);
  if (error) throw new Error(`Submission could not be updated: ${error.message}`);
  revalidatePath("/admin/submissions");
  revalidatePath("/admin");
}

export async function deleteSubmissionAction(formData: FormData) {
  await requireRole(["super_admin"], "/admin/submissions");
  const kindValue = String(formData.get("kind") ?? "");
  const id = String(formData.get("id") ?? "");
  if ((kindValue !== "contact" && kindValue !== "join") || !z.uuid().safeParse(id).success) {
    throw new Error("Invalid submission delete request.");
  }

  const table = kindValue === "join" ? "join_submissions" : "contact_submissions";
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from(table).delete().eq("id", id);
  if (error) throw new Error(`Submission could not be deleted: ${error.message}`);
  revalidatePath("/admin/submissions");
  revalidatePath("/admin");
}

export async function updateAdminProfileAction(formData: FormData) {
  const current = await requireRole(["super_admin", "executive_admin"], "/admin/users");
  const id = String(formData.get("id") ?? "");
  const role = roleSchema.safeParse(formData.get("role"));
  const isActive = formData.get("is_active") === "on";
  const displayName = String(formData.get("display_name") ?? "").trim().slice(0, 120);
  if (!z.uuid().safeParse(id).success || !role.success) throw new Error("Invalid administrator profile update.");
  if (current.role === "super_admin" && id === current.id && (!isActive || role.data !== "super_admin")) {
    throw new Error("You cannot remove your own active super-administrator access.");
  }
  const admin = createSupabaseAdminClient();
  const { data: target, error: targetError } = await admin.from("profiles")
    .select("id,email,display_name,role,is_active").eq("id", id).maybeSingle();
  if (targetError || !target) throw new Error("Administrator profile could not be loaded.");
  if (!mayManageAccount(current.role, target.role) || !mayAssignRole(current.role, role.data)) {
    throw new Error("Only a super administrator can manage or assign the super administrator role.");
  }
  if (current.role !== "super_admin" && id === current.id && (!isActive || role.data !== current.role)) {
    throw new Error("You cannot deactivate or change your own administrator role.");
  }
  const { data: invitations, error: invitationError } = await admin.from("admin_invitations")
    .select("status").eq("auth_user_id", id);
  if (invitationError) throw new Error("Administrator invitation status could not be verified.");
  if (invitations?.length && !invitations.some((invitation) => invitation.status === "accepted")) {
    throw new Error("This person must accept a valid invitation before their profile can be edited.");
  }
  const { data: updated, error } = await admin.from("profiles").update({
    display_name: displayName,
    role: role.data,
    is_active: isActive,
  }).eq("id", id).eq("role", target.role).select("id").maybeSingle();
  if (error) throw new Error(`Administrator profile could not be updated: ${error.message}`);
  if (!updated) throw new Error("This administrator's role changed while you were editing. Refresh and try again.");
  const { error: auditError } = await admin.from("audit_logs").insert({
    actor_id: current.id, actor_email: current.email, action: "update_administrator",
    entity_type: "profiles", entity_id: id, before_data: target,
    after_data: { display_name: displayName, role: role.data, is_active: isActive },
  });
  if (auditError) console.error("Administrator profile updated, but the audit entry failed", { code: auditError.code });
  revalidatePath("/admin/users");
}

export async function removeAdministratorAction(formData: FormData) {
  const current = await requireRole(["super_admin"], "/admin/users");
  const id = String(formData.get("id") ?? "");
  if (!z.uuid().safeParse(id).success) {
    throw new Error("Invalid administrator removal request.");
  }
  if (id === current.id) {
    throw new Error("You cannot remove your own super-administrator access.");
  }

  const supabase = await createSupabaseServerClient();
  const { data: target, error: targetError } = await supabase
    .from("profiles")
    .select("id,email,display_name,role,is_active")
    .eq("id", id)
    .maybeSingle();
  if (targetError) {
    throw new Error(`Administrator profile could not be loaded: ${targetError.message}`);
  }
  if (!target) {
    throw new Error("Administrator profile not found.");
  }

  let adminClient;
  try {
    adminClient = createSupabaseAdminClient();
  } catch (error) {
    throw new Error(
      error instanceof Error
        ? error.message
        : "The administrator removal service is not configured.",
    );
  }

  const { error: deleteError } = await adminClient.auth.admin.deleteUser(id);
  if (deleteError) {
    throw new Error(`Administrator account could not be removed: ${deleteError.message}`);
  }

  const { error: auditError } = await adminClient.from("audit_logs").insert({
    actor_id: current.id,
    actor_email: current.email,
    action: "remove_administrator",
    entity_type: "profiles",
    entity_id: id,
    before_data: target,
    after_data: null,
  });
  if (auditError) {
    console.error(`Administrator was removed, but the audit entry failed: ${auditError.message}`);
  }

  revalidatePath("/admin/users");
}

export async function inviteAdministratorAction(
  _previous: InviteAdministratorFormState,
  formData: FormData,
): Promise<InviteAdministratorFormState> {
  const current = await requireRole(["super_admin", "executive_admin"], "/admin/users");
  const parsed = inviteAdministratorSchema.safeParse({
    display_name: formData.get("display_name"),
    email: formData.get("email"),
    role: formData.get("role"),
  });
  if (!parsed.success) {
    return {
      message: "Please correct the invitation details.",
      fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<string, string[]>,
    };
  }
  if (!mayAssignRole(current.role, parsed.data.role)) {
    return { message: "Only a super administrator can invite another super administrator." };
  }

  let confirmationUrl: string;
  const { id: invitationId, nonce } = newInvitationChallenge();
  try {
    canonicalSiteOrigin();
    confirmationUrl = invitationDestination();
  } catch {
    return { message: "Set NEXT_PUBLIC_SITE_URL to the public HTTPS production origin (or localhost for local testing)." };
  }

  let adminClient;
  try {
    adminClient = createSupabaseAdminClient();
  } catch (error) {
    return { message: error instanceof Error ? error.message : "The invitation service is not configured." };
  }

  const { data: knownProfile, error: profileLookupError } = await adminClient.from("profiles").select("id,is_active,role")
    .eq("email", parsed.data.email).maybeSingle();
  if (profileLookupError) return { message: "Existing administrator accounts could not be checked. Please try again." };
  if (knownProfile && !mayManageAccount(current.role, knownProfile.role)) {
    return { message: "Only a super administrator can manage an existing super administrator account." };
  }
  if (knownProfile?.is_active) return { message: "This email already has active administrator access. Change its role in the list below." };
  const resendId = String(formData.get("resend_id") ?? "");
  if (resendId && !z.uuid().safeParse(resendId).success) return { message: "The invitation to resend is invalid." };
  const { data: earlierInvitations, error: earlierError } = await adminClient.from("admin_invitations")
    .select("id,kind,role,status,expires_at").eq("email", parsed.data.email).order("created_at", { ascending: false });
  if (earlierError) return { message: "Invitation status could not be checked. Apply the admin invitations migration and try again." };
  if (current.role !== "super_admin" && earlierInvitations?.some((invitation) =>
    invitation.role === "super_admin" && invitation.status === "pending")) {
    return { message: "Only a super administrator can manage an invitation to become a super administrator." };
  }
  if (resendId && !earlierInvitations?.some((invitation) => invitation.id === resendId && invitation.status !== "accepted")) {
    return { message: "Only an unused invitation for this email can be resent." };
  }
  if (resendId && earlierInvitations?.find((invitation) => invitation.id === resendId)?.role !== parsed.data.role) {
    return { message: "A resent invitation must keep its assigned role. Create a new invitation to change it." };
  }
  if (earlierInvitations?.some((invitation) => invitation.status === "pending" && new Date(invitation.expires_at).getTime() > Date.now() && invitation.id !== resendId)) {
    return { message: "This email already has a pending invitation. Revoke it or wait for it to expire before sending another." };
  }
  const kind = invitationKindForAccount(Boolean(knownProfile), earlierInvitations ?? []);
  const expiresAt = new Date(Date.now() + INVITE_LIFETIME_MINUTES * 60_000);
  const inviterName = current.displayName || current.email || "A club administrator";
  const roleAccess = {
    editor: "edit and publish website content",
    executive_admin: "edit website content and manage editors and executive administrators",
    super_admin: "manage website content and administrator access",
  }[parsed.data.role];
  const metadata = { full_name: parsed.data.display_name, inviter_name: inviterName,
    intended_role: parsed.data.role.replace("_", " "), role_access: roleAccess,
    expires_label: `${expiresAt.toLocaleString("en-BD", { timeZone: "Asia/Dhaka", dateStyle: "medium", timeStyle: "short" })} (Dhaka time)`,
    invitation_id: invitationId, invitation_nonce: nonce };
  let invitedUserId: string;
  if (knownProfile) {
    invitedUserId = knownProfile.id;
    const { data: authUser, error: readError } = await adminClient.auth.admin.getUserById(invitedUserId);
    if (readError || !authUser.user || authUser.user.email?.toLowerCase() !== parsed.data.email) {
      return { message: "The existing Auth account could not be verified for this invitation." };
    }
    const { error: metadataError } = await adminClient.auth.admin.updateUserById(invitedUserId, {
      user_metadata: { ...authUser.user.user_metadata, ...metadata },
    });
    if (metadataError) return { message: "The existing Auth account could not be prepared for invitation." };
    const { error: recordError } = await adminClient.from("admin_invitations").insert({
      id: invitationId, auth_user_id: invitedUserId, email: parsed.data.email,
      display_name: parsed.data.display_name, role: parsed.data.role,
      invited_by: current.id, invited_by_name: inviterName,
      kind, token_digest: invitationTokenDigest(nonce), expires_at: expiresAt.toISOString(),
    });
    if (recordError) return { message: "The invitation could not be recorded. Apply the admin invitations migration and try again." };
    const { error: emailError } = await adminClient.auth.signInWithOtp({ email: parsed.data.email,
      options: { shouldCreateUser: false, emailRedirectTo: confirmationUrl, data: metadata } });
    if (emailError) {
      await adminClient.from("admin_invitations").update({ status: "revoked", revoked_at: new Date().toISOString() }).eq("id", invitationId);
      console.error("Existing administrator invitation delivery failed", { code: emailError.code });
      return { message: "Supabase could not send the invitation email. Check its Auth SMTP settings and try again." };
    }
  } else {
    const { data, error } = await adminClient.auth.admin.inviteUserByEmail(parsed.data.email, {
      data: metadata, redirectTo: confirmationUrl,
    });
    if (error || !data.user) {
      console.error("Administrator invitation delivery failed", { code: error?.code ?? "missing_user" });
      return { message: "Supabase could not send the invitation email. Check its Auth SMTP settings and try again." };
    }
    invitedUserId = data.user.id;
    const { error: recordError } = await adminClient.from("admin_invitations").insert({
      id: invitationId, auth_user_id: invitedUserId, email: parsed.data.email,
      display_name: parsed.data.display_name, role: parsed.data.role,
      invited_by: current.id, invited_by_name: inviterName,
      kind, token_digest: invitationTokenDigest(nonce), expires_at: expiresAt.toISOString(),
    });
    if (recordError) {
      console.error("Administrator invitation record failed after Supabase accepted email", { code: recordError.code });
      return { message: "Supabase accepted the email, but the invitation could not be recorded. The link will not grant access. Apply the migration and resend." };
    }
  }
  const { error: supersedeError } = await adminClient.from("admin_invitations")
    .update({ status: "superseded" })
    .eq("auth_user_id", invitedUserId).eq("status", "pending").neq("id", invitationId);
  if (supersedeError) {
    await adminClient.from("admin_invitations").update({ status: "revoked", revoked_at: new Date().toISOString() }).eq("id", invitationId);
    console.error("Older administrator invitations could not be superseded", { code: supersedeError.code });
    return { message: "The new email was accepted, but the older link could not be disabled. No new invitation was activated. Please try again or contact an administrator." };
  }

  revalidatePath("/admin/users");
  return { ok: true, message: `Invitation sent to ${parsed.data.email}. It expires in ${INVITE_LIFETIME_MINUTES} minutes.` };
}

export async function resendAdministratorInvitationAction(formData: FormData) {
  await requireRole(["super_admin", "executive_admin"], "/admin/users");
  const result = await inviteAdministratorAction({}, formData);
  if (!result.ok) throw new Error(result.message ?? "The invitation could not be resent.");
}

export async function revokeAdministratorInvitationAction(formData: FormData) {
  const current = await requireRole(["super_admin", "executive_admin"], "/admin/users");
  const id = String(formData.get("id") ?? "");
  if (!z.uuid().safeParse(id).success) throw new Error("Invalid invitation.");
  const admin = createSupabaseAdminClient();
  const { data: invitation, error: readError } = await admin.from("admin_invitations")
    .select("role").eq("id", id).maybeSingle();
  if (readError || !invitation) throw new Error("The invitation could not be loaded.");
  if (!mayManageAccount(current.role, invitation.role)) {
    throw new Error("Only a super administrator can revoke a super administrator invitation.");
  }
  const { error } = await admin.from("admin_invitations").update({ status: "revoked", revoked_at: new Date().toISOString() })
    .eq("id", id).eq("status", "pending");
  if (error) throw new Error("The invitation could not be revoked.");
  revalidatePath("/admin/users");
}

export async function savePublicContactSettingsAction(
  _previous: ContactSettingsFormResult,
  formData: FormData,
): Promise<ContactSettingsFormResult> {
  const identity = await requireRole(["super_admin", "editor"], "/admin/settings/contact");
  const raw: Record<string, unknown> = Object.fromEntries([
    "institution", "clubName", "addressLine1", "addressLine2", "addressLine3",
    "email", "officeHours", "mapUrl", "mapEmbedUrl", "facebookUrl",
    "facebookHandle", "instagramUrl", "instagramHandle",
    ...roleContactDefinitions.map(({ key }) => `${key}Phone`),
  ].map((key) => [key, formData.get(key)]));
  for (const { key } of roleContactDefinitions) raw[`${key}ShowPublicly`] = formData.get(`${key}ShowPublicly`) === "on";
  const parsed = publicContactSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      message: "Please correct the highlighted contact details.",
      fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<string, string[]>,
    };
  }

  const { addressLine1, addressLine2, addressLine3, ...settings } = parsed.data;
  const roleContacts = Object.fromEntries(roleContactDefinitions.map(({ key }) => {
    const phone = normalizeContactPhone(parsed.data[`${key}Phone` as keyof typeof parsed.data] as string) ?? "";
    return [key, { phone, showPublicly: Boolean(phone && parsed.data[`${key}ShowPublicly` as keyof typeof parsed.data]) }];
  })) as PrivateRoleContacts;
  const value = {
    institution: settings.institution,
    clubName: settings.clubName,
    email: settings.email,
    officeHours: settings.officeHours,
    mapUrl: settings.mapUrl,
    mapEmbedUrl: settings.mapEmbedUrl,
    facebookUrl: settings.facebookUrl,
    facebookHandle: settings.facebookHandle,
    instagramUrl: settings.instagramUrl,
    instagramHandle: settings.instagramHandle,
    addressLines: [addressLine1, addressLine2, addressLine3].filter(Boolean),
    rolePhones: approvedRoleContacts(roleContacts).map(({ role, phone }) => ({ role, phone })),
  };
  let supabase;
  try {
    supabase = await createSupabaseServerClient();
  } catch {
    console.error("Contact settings save: database client unavailable");
    return { message: "Could not connect to contact settings. Please try again." };
  }
  let existing;
  try {
    existing = await supabase.from("site_settings").select("value").eq("key", "public_contact").maybeSingle();
  } catch {
    console.error("Contact settings save: existing settings read request failed");
    return { message: "Could not load existing contact settings. Nothing was saved; please try again." };
  }
  if (existing.error) {
    console.error("Contact settings save: existing settings read failed", { code: existing.error.code });
    return { message: `Could not load existing contact settings (database error ${existing.error.code || "unknown"}). Nothing was saved.` };
  }
  const oldValue = existing.data?.value;
  const storedPhone = oldValue && typeof oldValue === "object" && !Array.isArray(oldValue) && typeof oldValue.phone === "string" ? oldValue.phone : "";
  let write;
  try {
    write = await supabase.from("site_settings").upsert([
      { key: "public_contact", value: { ...value, phone: storedPhone }, description: "Public contact, approved role phone numbers, location, office hours, map, and social links.", updated_by: identity.id },
      { key: "contact_role_phones", value: roleContacts, description: "Private role contact numbers and individual public-display approvals.", updated_by: identity.id },
    ], { onConflict: "key" });
  } catch {
    console.error("Contact settings save: atomic settings write request failed");
    return { message: "Could not save contact settings because the database request failed. Nothing was saved; please try again." };
  }
  if (write.error) {
    console.error("Contact settings save: atomic settings write failed", { code: write.error.code });
    return { message: write.error.code === "42501" ? "You do not have permission to save these contact settings." : `Contact settings could not be saved (database error ${write.error.code || "unknown"}). Nothing was saved; please try again.` };
  }

  try {
    revalidateTag("settings:public_contact", { expire: 0 });
    revalidatePath("/contact");
    revalidatePath("/", "layout");
    revalidatePath("/admin/settings/contact");
  } catch {
    console.error("Contact settings save: cache invalidation failed");
    return { ok: true, message: "Contact settings were saved, but the public page may take a few minutes to update. Please refresh and check again." };
  }
  return { ok: true, message: "Contact settings saved and published." };
}

export async function updateMediaStatusAction(formData: FormData) {
  const identity = await requireRole(["super_admin", "editor"], "/admin/media");
  const id = String(formData.get("id") ?? "");
  const status = statusSchema.safeParse(formData.get("status"));
  if (!z.uuid().safeParse(id).success || !status.success) throw new Error("Invalid media update.");
  const supabase = await createSupabaseServerClient();
  const { data: asset, error: readError } = await supabase
    .from("media_assets")
    .select("id,bucket,object_path,original_name,mime_type")
    .eq("id", id)
    .single();
  if (readError) throw new Error(`Media could not be loaded: ${readError.message}`);

  let changes: Record<string, unknown> = {
    status: status.data,
    updated_by: identity.id,
  };

  if (status.data === "published" && asset.bucket === "cms-staging") {
    const { data: stagedFile, error: downloadError } = await supabase.storage
      .from("cms-staging")
      .download(asset.object_path);
    if (downloadError || !stagedFile) {
      throw new Error(`The staged file could not be validated: ${downloadError?.message ?? "File missing."}`);
    }

    const bytes = new Uint8Array(await stagedFile.arrayBuffer());
    const validated = validateMediaBytes(bytes, asset.mime_type);
    const publicPath = `media/${crypto.randomUUID()}.${validated.extension}`;
    const { error: publicUploadError } = await supabase.storage
      .from("cms-public")
      .upload(publicPath, bytes, {
        cacheControl: "31536000",
        contentType: validated.mimeType,
        upsert: false,
      });
    if (publicUploadError) {
      throw new Error(`The validated file could not be published: ${publicUploadError.message}`);
    }

    const publicUrl = supabase.storage.from("cms-public").getPublicUrl(publicPath).data.publicUrl;
    changes = {
      ...changes,
      bucket: "cms-public",
      object_path: publicPath,
      public_url: publicUrl,
    };
  }

  const { error } = await supabase.from("media_assets").update(changes).eq("id", id);
  if (error) throw new Error(`Media status could not be updated: ${error.message}`);

  if (status.data === "published" && asset.bucket === "cms-staging") {
    // Cleanup is best-effort because older installations may not yet have a
    // staging delete policy. The published object and metadata are immutable.
    await supabase.storage.from("cms-staging").remove([asset.object_path]);
  }
  revalidatePath("/admin/media");
}

export async function updateMediaMetadataAction(formData: FormData) {
  const identity = await requireAdmin("/admin/media");
  const parsed = mediaMetadataSchema.safeParse({
    id: formData.get("id"),
    original_name: formData.get("original_name"),
    alt_text: formData.get("alt_text"),
    caption: formData.get("caption"),
    credit: formData.get("credit"),
  });
  if (!parsed.success) throw new Error("Enter valid media details within the stated limits.");

  const supabase = await createSupabaseServerClient();
  const { data: asset, error: readError } = await supabase
    .from("media_assets")
    .select("id,bucket,status,mime_type,uploaded_by")
    .eq("id", parsed.data.id)
    .single();
  if (readError) throw new Error(`Media could not be loaded: ${readError.message}`);

  if (asset.mime_type.startsWith("image/") && parsed.data.alt_text.length < 3) {
    throw new Error("Add useful alternative text for this image.");
  }

  const { error } = await supabase.from("media_assets").update({
    original_name: safeOriginalName(parsed.data.original_name),
    alt_text: parsed.data.alt_text,
    caption: parsed.data.caption,
    credit: parsed.data.credit,
    updated_by: identity.id,
  }).eq("id", parsed.data.id);
  if (error) throw new Error(`Media details could not be saved: ${error.message}`);

  revalidatePath("/admin/media");
}
