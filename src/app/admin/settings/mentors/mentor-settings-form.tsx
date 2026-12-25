"use client";

import { Checkbox } from "@/components/ui/checkbox";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { MentorCard } from "@/components/features/mentor-card";
import { MediaChoicePicker } from "@/app/admin/_components/media-choice-picker";
import { saveMentorAction, setMentorsEnabledAction, type MentorSaveResult } from "@/app/admin/settings/mentors/actions";
import type { PublishedMediaChoice } from "@/lib/cms/admin-repository";
import { MENTOR_QUOTE_LIMIT, mentorPositionLabels, type Mentor } from "@/lib/mentors";

const fieldClass = "mt-1.5 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-navy-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-science-600";

function MentorEditor({ initial, media }: { initial: Mentor; media: PublishedMediaChoice[] }) {
  const router = useRouter();
  const [saved, setSaved] = useState(initial);
  const [value, setValue] = useState(initial);
  const [result, setResult] = useState<MentorSaveResult>({});
  const [pending, startTransition] = useTransition();
  const [uploading, setUploading] = useState(false);
  const [temporaryImage, setTemporaryImage] = useState<string | null>(null);
  const previewUrl = useRef<string | null>(null);
  const dirty = JSON.stringify(value) !== JSON.stringify(saved);

  useEffect(() => {
    return () => { if (previewUrl.current) URL.revokeObjectURL(previewUrl.current); };
  }, []);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    const linkWarn = (event: MouseEvent) => {
      const link = (event.target as HTMLElement).closest("a[href]");
      if (link && link.getAttribute("href")?.startsWith("/") && !window.confirm("You have unsaved mentor changes. Leave this page?")) event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", linkWarn, true);
    return () => { window.removeEventListener("beforeunload", warn); document.removeEventListener("click", linkWarn, true); };
  }, [dirty]);

  function change<K extends keyof Mentor>(key: K, next: Mentor[K]) {
    setValue((current) => ({ ...current, [key]: next }));
    setResult({});
  }

  async function uploadPortrait(file: File | undefined) {
    if (!file) return;
    if (file.size > 1024 * 1024) {
      setResult({ message: "Portrait images must be 1 MB or smaller. Compress the image and try again." });
      return;
    }
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
    const localUrl = URL.createObjectURL(file);
    previewUrl.current = localUrl;
    setTemporaryImage(localUrl);
    setUploading(true);
    setResult({});
    try {
      const data = new FormData();
      data.set("file", file);
      const response = await fetch("/api/admin/mentors/portrait", { method: "POST", body: data });
      const body = response.headers.get("content-type")?.includes("application/json")
        ? await response.json().catch(() => null) as { id?: string; url?: string; message?: string } | null
        : null;
      if (!body) throw new Error(response.status === 413 ? "Portrait images must be 1 MB or smaller." : `Upload failed (${response.status}). Please try again.`);
      if (!response.ok || !body.id || !body.url) throw new Error(body.message ?? "Upload failed.");
      setValue((current) => ({ ...current, portrait_media_id: body.id!, portrait_url: body.url! }));
      setResult({ ok: true, message: "Portrait uploaded to private staging. Save this entry to keep it as a draft or publish it." });
    } catch (error) {
      setResult({ message: error instanceof Error ? error.message : "Upload failed." });
    } finally {
      setTemporaryImage(null);
      URL.revokeObjectURL(localUrl);
      previewUrl.current = null;
      setUploading(false);
    }
  }

  function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData();
    for (const key of ["position", "name", "role_title", "quote", "portrait_media_id", "portrait_x", "portrait_y", "display_order", "status"] as const) {
      data.set(key, String(value[key] ?? ""));
    }
    startTransition(async () => {
      try {
        const response = await saveMentorAction({}, data);
        setResult(response);
        if (response.ok && response.saved) {
          setSaved(response.saved);
          setValue(response.saved);
          router.refresh();
        }
      } catch (error) {
        setResult({ message: error instanceof Error ? error.message : "Could not save this entry." });
      }
    });
  }

  const preview = { ...value, portrait_url: temporaryImage ?? value.portrait_url };
  const statusLabel = dirty ? "Unsaved preview" : saved.status === "published" ? "Saved and published" : "Saved draft";
  return (
    <section className="surface-card rounded-3xl border border-surface-border p-5 shadow-card sm:p-7">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
        <div><p className="text-xs font-extrabold uppercase tracking-wider text-teal-700">{mentorPositionLabels[value.position]}</p><h2 className="mt-1 font-display text-xl font-extrabold text-navy-950">{mentorPositionLabels[value.position]} entry</h2></div>
        <span className="rounded-full border border-surface-border bg-white px-3 py-1 text-xs font-bold text-slate-700">{statusLabel}</span>
      </div>
      <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1.1fr)_minmax(16rem,.9fr)]">
        <form onSubmit={save} className="grid min-w-0 gap-4 sm:grid-cols-2">
          <label className="text-sm font-bold text-navy-950">Name<input className={fieldClass} value={value.name} maxLength={120} onChange={(event) => change("name", event.target.value)} aria-invalid={Boolean(result.fieldErrors?.name)} /></label>
          <label className="text-sm font-bold text-navy-950">Displayed role/title<input className={fieldClass} value={value.role_title} maxLength={120} onChange={(event) => change("role_title", event.target.value)} aria-invalid={Boolean(result.fieldErrors?.role_title)} /></label>
          <label className="text-sm font-bold text-navy-950 sm:col-span-2">Message / quote<textarea className={`${fieldClass} min-h-64 resize-y leading-6`} rows={10} value={value.quote} maxLength={MENTOR_QUOTE_LIMIT} onChange={(event) => change("quote", event.target.value)} aria-invalid={Boolean(result.fieldErrors?.quote)} /><span className="mt-1 block text-right text-xs font-medium text-slate-600">{value.quote.length}/{MENTOR_QUOTE_LIMIT} characters · The homepage shows five lines; the full message appears on the mentor page.</span></label>
          <div className="min-w-0 sm:col-span-2"><label className="block min-w-0 text-sm font-bold text-navy-950">Portrait image<input className={`${fieldClass} min-w-0 file:mr-3 file:rounded-lg file:border-0 file:bg-science-100 file:px-3 file:py-1 file:font-bold file:text-science-700`} type="file" accept="image/jpeg,image/png,image/webp,image/avif" disabled={uploading || pending} onChange={(event) => { void uploadPortrait(event.target.files?.[0]); event.target.value = ""; }} /></label><p className="mt-1 text-xs text-slate-600">JPEG, PNG, WebP or AVIF; maximum 1 MB. New uploads stay private until you publish the entry. Save this entry to attach the portrait.</p>{uploading && <p role="status" className="mt-2 text-sm font-bold text-science-700">Uploading portrait…</p>}</div>
          <div className="sm:col-span-2"><MediaChoicePicker choices={media} selectedUrl={value.portrait_url ?? undefined} onSelect={(asset) => setValue((current) => ({ ...current, portrait_media_id: asset.id, portrait_url: asset.public_url }))} placeholder="Or choose an existing published image…" /></div>
          {value.portrait_media_id && <button type="button" className="justify-self-start text-sm font-bold text-red-700 underline" onClick={() => { change("portrait_media_id", null); setValue((current) => ({ ...current, portrait_media_id: null, portrait_url: null })); }}>Remove portrait from this entry</button>}
          <label className="text-sm font-bold text-navy-950">Horizontal portrait position: {value.portrait_x}%<input className="mt-3 w-full accent-teal-600" type="range" min="0" max="100" value={value.portrait_x} onChange={(event) => change("portrait_x", Number(event.target.value))} /></label>
          <label className="text-sm font-bold text-navy-950">Vertical portrait position: {value.portrait_y}%<input className="mt-3 w-full accent-teal-600" type="range" min="0" max="100" value={value.portrait_y} onChange={(event) => change("portrait_y", Number(event.target.value))} /></label>
          <label className="text-sm font-bold text-navy-950">Display order<select className={fieldClass} value={value.display_order} onChange={(event) => change("display_order", Number(event.target.value))}>{[1, 2, 3].map((number) => <option key={number} value={number}>{number}</option>)}</select></label>
          <label className="text-sm font-bold text-navy-950">Publication status<select className={fieldClass} value={value.status} onChange={(event) => change("status", event.target.value as Mentor["status"])}><option value="draft">Draft</option><option value="published">Published</option></select></label>
          <p className="text-xs leading-5 text-slate-600 sm:col-span-2">Publishing requires a name, displayed role, and quote. Published entries remain hidden while the section switch is off.</p>
          {result.message && <p role={result.ok ? "status" : "alert"} className={`rounded-xl border px-4 py-3 text-sm font-bold sm:col-span-2 ${result.ok ? "border-teal-300 bg-teal-50 text-teal-900" : "border-slate-300 bg-slate-50 text-slate-700"}`}>{result.message}</p>}
          {result.fieldErrors && <ul className="text-sm text-red-700 sm:col-span-2">{Object.entries(result.fieldErrors).flatMap(([field, errors]) => errors.map((error) => <li key={`${field}-${error}`}>{field.replaceAll("_", " ")}: {error}</li>))}</ul>}
          <button type="submit" disabled={pending || uploading} className="min-h-11 rounded-xl bg-navy-950 px-5 text-sm font-extrabold text-white disabled:opacity-50 sm:justify-self-start">{pending ? "Saving…" : "Save entry"}</button>
        </form>
        <div><p className="mb-3 text-xs font-extrabold uppercase tracking-wider text-science-700">{statusLabel} · homepage card</p><MentorCard mentor={preview} preview /><details className="mt-4 rounded-2xl border border-surface-border bg-white p-4"><summary className="cursor-pointer text-sm font-bold text-teal-700">Read full message preview</summary><blockquote className="mt-4 whitespace-pre-wrap break-words border-l-2 border-teal-400 pl-4 text-base leading-7 text-slate-700">{value.quote || "Message not added yet."}</blockquote></details></div>
      </div>
    </section>
  );
}

export function MentorSettingsForm({ initialMentors, initialEnabled, media }: { initialMentors: Mentor[]; initialEnabled: boolean; media: PublishedMediaChoice[] }) {
  const [enabled, setEnabled] = useState(initialEnabled);
  const [switchMessage, setSwitchMessage] = useState("");
  const [switchPending, startSwitch] = useTransition();
  const router = useRouter();
  function toggle(next: boolean) {
    startSwitch(async () => {
      try {
        const response = await setMentorsEnabledAction(next);
        setSwitchMessage(response.message);
        if (response.ok) { setEnabled(next); router.refresh(); }
      } catch (error) { setSwitchMessage(error instanceof Error ? error.message : "Could not update section visibility."); }
    });
  }
  return <div className="mt-8 grid gap-6">
    <section className="surface-card flex flex-wrap items-center justify-between gap-5 rounded-3xl border border-surface-border p-5 shadow-card sm:p-7">
      <div><h2 className="font-display text-lg font-extrabold text-navy-950">Show mentor section on homepage</h2><p className="mt-1 text-sm text-slate-600">Only saved, published entries appear. The section stays hidden when none are published.</p>{switchMessage && <p role="status" className="mt-2 text-sm font-bold text-teal-700">{switchMessage}</p>}</div>
      <label className="inline-flex min-h-11 cursor-pointer items-center gap-3 text-sm font-extrabold text-navy-950"><Checkbox role="switch" checked={enabled} disabled={switchPending} onChange={(event) => toggle(event.target.checked)} className="shrink-0" />{switchPending ? "Saving…" : enabled ? "Enabled" : "Disabled"}</label>
    </section>
    {initialMentors.map((mentor) => <MentorEditor key={mentor.position} initial={mentor} media={media} />)}
  </div>;
}
