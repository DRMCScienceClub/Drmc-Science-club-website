"use client";

import { Checkbox } from "@/components/ui/checkbox";

import { Select } from "@/components/ui/select";
import { DatePicker } from "@/components/ui/date-picker";
import Link from "next/link";
import Image from "next/image";
import { useActionState, useCallback, useState } from "react";
import { saveCmsRecordAction, type CmsFormResult } from "@/app/admin/actions";
import { FestivalOrganizationsField } from "@/app/admin/_components/festival-organizations-field";
import { CampusAmbassadorSettings } from "@/app/admin/_components/campus-ambassador-settings";
import { MediaChoicePicker } from "@/app/admin/_components/media-choice-picker";
import { DirectMediaUpload, DirectUploadProvider, useDirectUploadBusy } from "@/app/admin/_components/direct-media-upload";
import {
  FestivalScheduleField,
  FestivalSegmentsField,
} from "@/app/admin/_components/festival-programme-fields";
import { VisualStructuredDataField } from "@/app/admin/_components/visual-structured-data-field";
import { Icon } from "@/components/ui/icon";
import type { AdminRole } from "@/lib/auth";
import type { CmsRecord, PublishedMediaChoice } from "@/lib/cms/admin-repository";
import { slugify, type CmsField, type CmsResource } from "@/lib/cms/resources";
import {dhakaLocalInput} from "@/lib/dhaka-time";
import type { ScheduleSegment } from "@/lib/festival-schedule";

const initialState: CmsFormResult = { ok: false, message: "" };

function nestedData(record: CmsRecord | null, key: string) {
  const data = record?.data;
  return data && typeof data === "object" ? data[key] : undefined;
}

function valueFor(field: CmsField, record: CmsRecord | null) {
  if (!record) {
    if (field.name === "festival_phase") return "upcoming";
    if (field.type === "json") return field.name.endsWith("_json") && field.name !== "data_json" ? "[]" : "{}";
    if (field.type === "datetime-local" && field.name === "starts_at") return "";
    return "";
  }

  if (field.name === "data_json") return JSON.stringify(record.data ?? {}, null, 2);
  if (field.name === "achievement_year") return String(record.achievement_year ?? nestedData(record, "year") ?? "");
  if (field.name === "achievement_month") return String(record.achievement_month ?? nestedData(record, "month") ?? "");
  if (field.name === "achievement_day") return String(record.achievement_day ?? nestedData(record, "day") ?? "");
  if (field.name === "display_order") return String(record.display_order ?? nestedData(record, "displayOrder") ?? "");
  if (field.name === "festival_phase") return String(nestedData(record,"status")??"upcoming");
  if (field.name === "registration_opens_at" || field.name === "registration_closes_at") {
    const registration=nestedData(record,"registration");
    const key=field.name === "registration_opens_at" ? "opensAt" : "closesAt";
    const stored=registration && typeof registration === "object" ? (registration as Record<string,unknown>)[key] : undefined;
    return typeof stored === "string" ? dhakaLocalInput(stored) : "";
  }
  const linkPaths: Record<string, string> = {
    brochure_url: "brochure",
    rulebook_url: "rulebook",
    registration_url: "registration",
    registration_label: "registration",
    certificate_url: "certificate",
    external_news_url: "externalNews",
    external_video_url: "externalVideo",
  };
  if (linkPaths[field.name]) {
    const link = nestedData(record, linkPaths[field.name]);
    if (link && typeof link === "object") {
      const value = link as Record<string, unknown>;
      return String(field.name === "registration_label" ? value.label ?? "" : value.href ?? "");
    }
  }
  const nestedKey: Record<string, string> = {
    sponsors_json: "sponsors",
    partners_json: "partners",
    segments_json: "segments",
    campus_ambassador_json: "campusAmbassador",
    schedule_json: "schedule",
    results_json: "results",
  };
  if (nestedKey[field.name]) return JSON.stringify(nestedData(record, nestedKey[field.name]) ?? [], null, 2);
  if (field.name === "recipients" && Array.isArray(record.recipients)) return record.recipients.join(", ");
  const value = record[field.name];
  if (field.type === "datetime-local" && typeof value === "string") return dhakaLocalInput(value);
  return typeof value === "string" || typeof value === "number" ? String(value) : "";
}

function FieldError({ messages }: { messages?: string[] }) {
  if (!messages?.length) return null;
  return <>{messages.map((message) => <p key={message} className="mt-1.5 text-xs font-bold text-red-700">{message}</p>)}</>;
}

const documentFields = new Set(["brochure_url", "rulebook_url", "certificate_url"]);

function MediaUrlField({ field, record, resource, errors, media }: { field: CmsField; record: CmsRecord | null; resource: CmsResource; errors?: string[]; media: PublishedMediaChoice[] }) {
  const [url, setUrl] = useState(valueFor(field, record));
  const documentField = documentFields.has(field.name);
  const mediaKind = field.name === "certificate_url" ? "either" : documentField ? "document" : "image";
  const choices = media.filter((asset) => field.name === "certificate_url" || (documentField ? asset.mime_type === "application/pdf" : asset.mime_type.startsWith("image/")));
  const previewable = !documentField && (url.startsWith("/") || /^https?:\/\//.test(url));
  const label = field.name === "cover_image_url" && resource.key === "activities" ? "Activity poster image" : field.label;
  return (
    <div className="min-w-0 md:col-span-2">
      <label htmlFor={`cms-media-${field.name}`} className="text-sm font-extrabold text-navy-900">{label}</label>
      <div className="mt-2 grid min-w-0 gap-3 lg:grid-cols-[6rem_minmax(0,1fr)]">
        <div className="relative grid size-24 place-items-center overflow-hidden rounded-xl border admin-blue-inner">
          {previewable ? <Image src={url} alt="Selected cover preview" fill sizes="96px" className="object-contain p-2" /> : <Icon name="download" className="size-7 text-slate-300" />}
        </div>
        <div className="min-w-0 space-y-2">
          <input type="hidden" name={field.name} value={url} />
          <input id={`cms-media-${field.name}`} type="text" value={url.startsWith("media:") ? "" : url} onChange={(event) => setUrl(event.target.value)} placeholder={url.startsWith("media:") ? "Uploaded file attached · enter URL to replace" : "https://… or an approved asset path"} className="min-h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-xs font-semibold text-navy-950 shadow-sm" />
          <DirectMediaUpload label={label} value={url} kind={mediaKind} onUploaded={(result) => setUrl(result.reference)} onRemove={() => setUrl("")} />
          <MediaChoicePicker
            choices={choices}
            selectedUrl={url}
            placeholder={`Choose existing ${documentField ? "document" : "image"}…`}
            onSelect={(asset) => { if (asset.public_url) setUrl(asset.public_url); }}
          />
        </div>
      </div>
      {field.help && <p className="mt-1.5 text-xs leading-5 text-slate-500">{field.help}</p>}
      <FieldError messages={errors} />
    </div>
  );
}

function EditorField({ field, record, resource, errors, media }: { field: CmsField; record: CmsRecord | null; resource: CmsResource; errors?: string[]; media: PublishedMediaChoice[] }) {
  if (field.name === "cover_image_url" || documentFields.has(field.name)) {
    return <MediaUrlField field={field} record={record} resource={resource} errors={errors} media={media} />;
  }
  if (field.type === "checkbox") {
    return (
      <label className="flex min-h-12 items-center gap-3 rounded-xl border admin-blue-inner px-4">
        <Checkbox name={field.name} defaultChecked={Boolean(record?.[field.name])} className="shrink-0" />
        <span><span className="block text-sm font-extrabold text-navy-900">{field.label}</span>{field.help && <span className="mt-0.5 block text-xs leading-5 text-slate-500">{field.help}</span>}</span>
      </label>
    );
  }

  const className = "min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-navy-950 shadow-sm placeholder:text-slate-400";
  const examples: Record<string, string> = { edition: "e.g. 18th", festival_year: "e.g. 2027", venue: "e.g. Dhaka Residential Model College", location: "e.g. College auditorium", competition: "e.g. National Science Olympiad", achievement_year: "e.g. 2026", recipients: "e.g. Student Name, Team Name", registration_label: "e.g. Register now", link_label: "e.g. Read more", link_url: "https://example.com/page", message: "Write the notice visitors should read…", summary: "Write a short introduction for visitors…" };
  const example = field.placeholder ?? examples[field.name] ?? (field.type === "url" ? "https://example.com/page" : `Enter ${field.label.toLowerCase()}…`);
  const id = `cms-${field.name}`;
  const notificationOrder = resource.key === "notifications" ? ({ tone: "md:order-1", link_label: "md:order-2", starts_at: "md:order-3", ends_at: "md:order-4", link_url: "md:order-5" } as Record<string, string>)[field.name] : undefined;
  return (
    <div className={[field.fullWidth ? "md:col-span-2" : "", notificationOrder].filter(Boolean).join(" ")}>
      <label htmlFor={id} className="text-sm font-extrabold text-navy-900">{field.label}{field.required && <span className="ml-1 text-red-600" aria-hidden="true">*</span>}</label>
      {field.type === "select" ? (
        <Select id={id} name={field.name} required={field.required} defaultValue={valueFor(field, record)} className={`mt-2 ${className}`}>
          {!field.required && <option value="">Select…</option>}
          {field.options?.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </Select>
      ) : field.type === "datetime-local" ? (
        <DatePicker id={id} name={field.name} type="datetime-local" required={field.required} defaultValue={valueFor(field, record)} className={`mt-2 ${className}`} />
      ) : field.type === "textarea" || field.type === "json" ? (
        <textarea id={id} name={field.name} required={field.required} defaultValue={valueFor(field, record)} placeholder={example} rows={field.type === "json" ? 10 : 4} spellCheck={field.type !== "json"} className={`mt-2 resize-y ${className} ${field.type === "json" ? "font-mono text-xs leading-5" : "leading-6"}`} />
      ) : (
        <input id={id} name={field.name} type={field.type} required={field.required} defaultValue={valueFor(field, record)} placeholder={example} className={`mt-2 ${className}`} />
      )}
      <p className="mt-1.5 text-xs leading-5 text-slate-500">{field.help ?? (field.type === "select" ? "Choose the option that matches this record." : field.type === "datetime-local" || field.type === "date" ? "Choose the date and time for this record." : "Example text is guidance only and is not saved.")}</p>
      <FieldError messages={errors} />
    </div>
  );
}

function CmsEditorFormContent({
  resource,
  record,
  role,
  media,
}: {
  resource: CmsResource;
  record: CmsRecord | null;
  role: AdminRole;
  media: PublishedMediaChoice[];
}) {
  const [state, action, pending] = useActionState(saveCmsRecordAction, initialState);
  const initialTitle = record?.title ?? "";
  const initialSlug = record?.slug ?? "";
  const [title, setTitle] = useState(initialTitle);
  const [slug, setSlug] = useState(initialSlug);
  const [slugEdited, setSlugEdited] = useState(Boolean(initialSlug));
  const [festivalStartsAt, setFestivalStartsAt] = useState(() => resource.key === "festivals" ? valueFor(resource.fields.find(field => field.name === "starts_at")!, record) : "");
  const [festivalEndsAt, setFestivalEndsAt] = useState(() => resource.key === "festivals" ? valueFor(resource.fields.find(field => field.name === "ends_at")!, record) : "");
  const [festivalSegments, setFestivalSegments] = useState<ScheduleSegment[]>(() => {
    const value = nestedData(record, "segments");
    return Array.isArray(value) ? value as ScheduleSegment[] : [];
  });
  const onFestivalSegmentsChange = useCallback((segments: ScheduleSegment[]) => setFestivalSegments(segments), []);
  const canPublish = true;
  const uploadBusy = useDirectUploadBusy();

  return (
    <form action={action} onSubmitCapture={(event) => { if (uploadBusy) event.preventDefault(); }} className="mt-7 grid w-full min-w-0 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_19rem]">
      <input type="hidden" name="resource" value={resource.key} />
      <input type="hidden" name="id" value={record?.id ?? ""} />

      <div className="w-full min-w-0 space-y-6">
        <section className="min-w-0 rounded-2xl border admin-blue-card p-5 shadow-card sm:p-6" aria-labelledby="editor-content-heading">
          <div className="border-b border-slate-200 pb-4">
            <h2 id="editor-content-heading" className="font-display text-xl font-extrabold text-navy-950">Public content</h2>
            <p className="mt-1 text-sm leading-6 text-slate-500">The title, URL, summary, and presentation fields visible on the public website.</p>
          </div>
          <div className="mt-5 grid min-w-0 gap-5 md:grid-cols-2">
            {resource.fields.map((field) => field.name === "title" ? (
              <div key={field.name} className="md:col-span-2">
                <label htmlFor="cms-title" className="text-sm font-extrabold text-navy-900">Title <span className="text-red-600" aria-hidden="true">*</span></label>
                <input id="cms-title" name="title" required value={title} placeholder={`e.g. ${resource.singular === "festival" ? "DRMC National Science Carnival" : resource.singular === "activity" ? "Science workshop" : resource.singular === "achievement" ? "National Olympiad award" : resource.singular === "notification" ? "Festival registration update" : `New ${resource.singular}`}`} onChange={(event) => { const next = event.target.value; setTitle(next); if (!slugEdited) setSlug(slugify(next)); }} className="mt-2 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-navy-950 shadow-sm placeholder:text-slate-400" />
                <p className="mt-1.5 text-xs leading-5 text-slate-500">Use the name visitors should see on the website.</p>
                <FieldError messages={state.fieldErrors?.title} />
              </div>
            ) : field.name === "slug" ? (
              <div key={field.name} className={resource.key === "notifications" ? "md:col-span-2" : undefined}>
                <label htmlFor="cms-slug" className="text-sm font-extrabold text-navy-900">URL slug</label>
                <input id="cms-slug" name="slug" value={slug} placeholder="e.g. science-workshop-2027" onChange={(event) => { setSlugEdited(true); setSlug(slugify(event.target.value)); }} className="mt-2 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm font-semibold text-navy-950 shadow-sm placeholder:text-slate-400" />
                <p className="mt-1.5 text-xs leading-5 text-slate-500">Generated from the title; you can edit it before saving.</p>
                <FieldError messages={state.fieldErrors?.slug} />
              </div>
            ) : (field.name === "sponsors_json" || field.name === "partners_json") ? (
              <FestivalOrganizationsField
                key={field.name}
                name={field.name}
                label={field.name === "sponsors_json" ? "Sponsors" : "Partners"}
                initialValue={valueFor(field, record)}
                media={media}
                errors={state.fieldErrors?.[field.name]}
              />
            ) : field.name === "segments_json" ? (
              <FestivalSegmentsField key={field.name} initialValue={valueFor(field, record)} errors={state.fieldErrors?.[field.name]} onChange={onFestivalSegmentsChange}/>
            ) : field.name === "campus_ambassador_json" ? (
              <CampusAmbassadorSettings key={field.name} initialValue={valueFor(field, record)} errors={state.fieldErrors?.[field.name]}/>
            ) : field.name === "schedule_json" ? (
              <FestivalScheduleField key={field.name} initialValue={valueFor(field, record)} segments={festivalSegments} festivalStartsAt={festivalStartsAt} festivalEndsAt={festivalEndsAt} errors={state.fieldErrors?.[field.name]} />
            ) : resource.key === "festivals" && (field.name === "starts_at" || field.name === "ends_at") ? (
              <div key={field.name}>
                <label htmlFor={`cms-${field.name}`} className="text-sm font-extrabold text-navy-900">{field.label}</label>
                <DatePicker id={`cms-${field.name}`} name={field.name} type="datetime-local" value={field.name === "starts_at" ? festivalStartsAt : festivalEndsAt} onValueChange={field.name === "starts_at" ? setFestivalStartsAt : setFestivalEndsAt} className="mt-2 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-navy-950 shadow-sm" />
                {field.help && <p className="mt-1.5 text-xs leading-5 text-slate-500">{field.help}</p>}
                <FieldError messages={state.fieldErrors?.[field.name]} />
              </div>
            ) : field.name === "results_json" ? (
              <div key={field.name}>{record?.id ? <a className="font-bold text-science-700 underline" href={`/admin/results?festival=${record.id}`}>Manage festival results</a> : "Save this festival to manage its results."}</div>
            ) : field.name === "data_json" ? (
              <VisualStructuredDataField key={field.name} resource={resource.key} initialValue={valueFor(field, record)} media={media} errors={state.fieldErrors?.[field.name]} />
            ) : <EditorField key={field.name} field={field} record={record} resource={resource} errors={state.fieldErrors?.[field.name]} media={media} />)}
          </div>
        </section>

        {state.message && (
          <div role={state.ok ? "status" : "alert"} className={`rounded-xl border px-4 py-3 text-sm font-bold xl:hidden ${state.ok ? "border-teal-200 bg-teal-50 text-teal-800" : "border-red-200 bg-red-50 text-red-900"}`}>{state.message}</div>
        )}
      </div>

      <aside className="w-full min-w-0 space-y-5 xl:sticky xl:top-6">
        <section className="rounded-2xl border admin-blue-card p-5 shadow-card">
          <h2 className="font-display text-lg font-extrabold text-navy-950">Publication</h2>
          <label htmlFor="cms-status" className="mt-4 block text-sm font-extrabold text-navy-900">State</label>
          <Select id="cms-status" name="status" defaultValue={record?.status ?? "draft"} className="mt-2 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-bold text-slate-700">
            <option value="draft">Draft</option>
            {canPublish && <option value="published">Published</option>}
            {canPublish && <option value="archived">Archived</option>}
          </Select>
          <label className="mt-4 flex items-start gap-3 rounded-xl bg-science-50 p-3.5">
            <Checkbox name="is_featured" defaultChecked={Boolean(record?.is_featured)} className="mt-0.5 shrink-0" />
            <span><span className="block text-sm font-extrabold text-navy-900">Feature on homepage</span><span className="mt-0.5 block text-xs leading-5 text-slate-500">{resource.key === "festivals" ? "For published festivals only. Selecting this one replaces the previous featured festival." : "Subject to the collection's homepage placement."}</span></span>
          </label>
        </section>

        <section className="rounded-2xl border admin-blue-card p-5 shadow-card">
          {state.segmentRemoval && (
            <section className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950" aria-labelledby="segment-registration-decision">
              <h3 id="segment-registration-decision" className="font-extrabold">Choose what happens to these registrations</h3>
              <ul className="mt-2 space-y-1 text-sm">
                {state.segmentRemoval.map((segment) => (
                  <li key={segment.title}>{segment.title}: {segment.registrations} registration{segment.registrations === 1 ? "" : "s"}</li>
                ))}
              </ul>
              <p className="mt-3 text-xs leading-5">Keeping them preserves the records in Participants; their segment will appear by its saved segment name/slug. Deleting them is permanent and also removes linked pending verification records.</p>
              <button
                type="submit"
                formAction={action}
                name="segmentRemovalDecision"
                value="keep"
                disabled={pending || uploadBusy}
                className="mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-teal-700 bg-teal-50 px-3 text-sm font-extrabold text-teal-900 hover:bg-teal-100 disabled:opacity-60"
              >Remove segment and keep registrations</button>
              {role === "super_admin" && (
                <button
                  type="submit"
                  formAction={action}
                  name="segmentRemovalDecision"
                  value="delete"
                  disabled={pending || uploadBusy}
                  className="mt-2 inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-red-300 bg-red-50 px-3 text-sm font-extrabold text-red-900 hover:bg-red-100 disabled:opacity-60"
                >Delete registrations and segment</button>
              )}
            </section>
          )}
          {state.message && (
            <div role={state.ok ? "status" : "alert"} className={`mb-4 hidden rounded-xl border px-3.5 py-3 text-xs font-bold leading-5 xl:block ${state.ok ? "border-teal-200 bg-teal-50 text-teal-800" : "border-red-200 bg-red-50 text-red-900"}`}>
              {state.message}
            </div>
          )}
          <button disabled={pending || uploadBusy} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-navy-950 px-5 text-sm font-extrabold text-white transition-colors hover:bg-navy-800 disabled:cursor-wait disabled:bg-slate-400">
            {uploadBusy ? "Finish uploading…" : pending ? "Saving…" : record ? "Save changes" : "Create draft"}
            {!pending && <Icon name="check" className="size-4" />}
          </button>
          <Link href={`/admin/${resource.key}`} className="mt-2 inline-flex min-h-10 w-full items-center justify-center rounded-xl px-4 text-sm font-bold text-slate-600 hover:bg-slate-100">Cancel</Link>
        </section>
      </aside>
    </form>
  );
}

export function CmsEditorForm(props: { resource: CmsResource; record: CmsRecord | null; role: AdminRole; media: PublishedMediaChoice[] }) {
  return <DirectUploadProvider><CmsEditorFormContent {...props} /></DirectUploadProvider>;
}
