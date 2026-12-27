"use client";

import Image from "next/image";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/icon";

type UploadKind = "image" | "document" | "either";
type UploadResult = { reference: string; previewUrl: string; name: string; mimeType: string; width?: number; height?: number; altText: string };
type UploadContextValue = { busy: boolean; setUploading: (id: string, uploading: boolean) => void };
const UploadContext = createContext<UploadContextValue | null>(null);
const allowed = "JPEG, PNG, WebP, AVIF · maximum 1 MB; PDF · maximum 25 MB";

export function DirectUploadProvider({ children }: { children: React.ReactNode }) {
  const [active, setActive] = useState<string[]>([]);
  const setUploading = useCallback((id: string, uploading: boolean) => {
    setActive((current) => uploading ? current.includes(id) ? current : [...current, id] : current.filter((item) => item !== id));
  }, []);
  return <UploadContext.Provider value={{ busy: active.length > 0, setUploading }}>{children}</UploadContext.Provider>;
}

export function useDirectUploadBusy() {
  return useContext(UploadContext)?.busy ?? false;
}

export function DirectMediaUpload({ label, value, kind = "image", altText = "", onUploaded, onRemove }: {
  label: string;
  value: string;
  kind?: UploadKind;
  altText?: string;
  onUploaded: (result: UploadResult) => void;
  onRemove: () => void;
}) {
  const context = useContext(UploadContext);
  const id = useRef(crypto.randomUUID()).current;
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [description, setDescription] = useState(altText || `${label} for this record`);
  const [preview, setPreview] = useState("");
  const [filename, setFilename] = useState("");
  const [mimeType, setMimeType] = useState("");
  const accept = kind === "document" ? "application/pdf" : kind === "image" ? "image/jpeg,image/png,image/webp,image/avif" : "image/jpeg,image/png,image/webp,image/avif,application/pdf";

  useEffect(() => {
    if (!value.startsWith("media:")) return;
    const controller = new AbortController();
    fetch(`/api/admin/media?id=${encodeURIComponent(value.slice(6))}`, { signal: controller.signal, cache: "no-store" })
      .then(async (response) => response.ok ? await response.json() as { url?: string; name?: string; altText?: string; mimeType?: string } : null)
      .then((asset) => {
        if (!asset) return;
        setPreview(asset.url ?? "");
        setFilename(asset.name ?? "");
        setMimeType(asset.mimeType ?? "");
        if (asset.altText) setDescription(asset.altText);
      }).catch(() => undefined);
    return () => controller.abort();
  }, [value]);

  async function upload(file: File | undefined) {
    if (!file || busy) return;
    setError("");
    setMessage("");
    if (file.type.startsWith("image/") && file.size > 1024 * 1024) { setError("Images must be 1 MB or smaller. Compress the image and try again."); return; }
    if (file.size > 25 * 1024 * 1024) { setError("The file exceeds the 25 MB limit."); return; }
    if (!accept.split(",").includes(file.type)) { setError(`Choose ${kind === "document" ? "a PDF" : kind === "image" ? "an image" : "a supported image or PDF"}.`); return; }
    setBusy(true);
    context?.setUploading(id, true);
    try {
      const form = new FormData();
      form.set("file", file);
      form.set("alt_text", description.trim() || `${label} for this record`);
      form.set("kind", kind);
      const response = await fetch("/api/admin/media", { method: "POST", body: form });
      const result = response.headers.get("content-type")?.includes("application/json")
        ? await response.json().catch(() => null) as { ok?: boolean; id?: string; url?: string; name?: string; mimeType?: string; width?: number; height?: number; message?: string } | null
        : null;
      if (!result) throw new Error(response.status === 413 ? "The upload request is too large. Images must be 1 MB or smaller." : `Upload failed (${response.status}). Please try again.`);
      if (!response.ok || !result.ok || !result.id) throw new Error(result.message ?? "Upload failed.");
      if (kind === "document" && result.mimeType !== "application/pdf") throw new Error("This field needs a PDF.");
      if (kind === "image" && !result.mimeType?.startsWith("image/")) throw new Error("This field needs an image.");
      const reference = `media:${result.id}`;
      setPreview(result.url ?? "");
      setFilename(result.name ?? file.name);
      setMimeType(result.mimeType ?? file.type);
      onUploaded({ reference, previewUrl: result.url ?? "", name: result.name ?? file.name,
        mimeType: result.mimeType ?? file.type, width: result.width ?? undefined, height: result.height ?? undefined,
        altText: description.trim() || `${label} for this record` });
      setMessage("Uploaded to private staging. Save this record to attach it.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Upload failed. Try again.");
    } finally {
      setBusy(false);
      context?.setUploading(id, false);
    }
  }

  const displayedPreview = value.startsWith("media:") ? preview : value;
  const previewIsImage = mimeType ? mimeType.startsWith("image/") : kind === "image" || (kind === "either" && !/\.pdf($|\?)/i.test(displayedPreview));
  const displayName = filename || (value ? value.startsWith("media:") ? "Uploaded file" : value.split("/").at(-1) ?? value : "No file selected");
  return <div className={`w-full min-w-0 rounded-xl border border-dashed p-3 ${dragging ? "border-science-500 bg-science-50" : "border-surface-border bg-slate-50/60"}`}
    onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
    onDragLeave={() => setDragging(false)}
    onDrop={(event) => { event.preventDefault(); setDragging(false); void upload(event.dataTransfer.files[0]); }}>
    <div className="grid min-w-0 grid-cols-[4rem_minmax(0,1fr)] items-center gap-3">
      <div className="relative grid size-16 shrink-0 place-items-center overflow-hidden rounded-lg border border-surface-border bg-white">
        {displayedPreview && previewIsImage ? <Image src={displayedPreview} alt="Selected media preview" fill sizes="64px" className="object-contain p-1" unoptimized={displayedPreview.includes("/storage/v1/object/sign/")} /> : <Icon name={kind === "document" ? "book" : "download"} className="size-6 text-science-700" />}
      </div>
      <div className="min-w-0"><p className="truncate text-xs font-bold text-navy-950" title={displayName}>{displayName}</p><p className="mt-1 text-xs leading-5 text-slate-600">{kind === "document" ? "PDF · maximum 25 MB" : kind === "image" ? "JPEG, PNG, WebP, AVIF · maximum 1 MB" : allowed}</p></div>
    </div>
    <div className="mt-3 flex min-w-0 flex-wrap gap-2">
      <button type="button" disabled={busy} onClick={() => input.current?.click()} className="min-h-10 whitespace-nowrap rounded-lg bg-science-700 px-3 text-xs font-extrabold text-white disabled:opacity-50">{busy ? "Uploading…" : value ? "Replace file" : `Upload ${kind === "document" ? "PDF" : "image"}`}</button>
      {value && <button type="button" disabled={busy} onClick={() => { setPreview(""); setFilename(""); setMessage(""); onRemove(); }} className="min-h-10 whitespace-nowrap rounded-lg border border-red-200 px-3 text-xs font-bold text-red-700 disabled:opacity-50">Remove</button>}
    </div>
    <input ref={input} type="file" accept={accept} className="sr-only" tabIndex={-1} onChange={(event) => { void upload(event.target.files?.[0]); event.target.value = ""; }} />
    {kind !== "document" && <label className="mt-3 block text-xs font-bold text-navy-950">Image description<input value={description} onChange={(event) => setDescription(event.target.value)} maxLength={240} className="mt-1 min-h-10 w-full rounded-lg border border-surface-border bg-white px-3 text-sm" /></label>}
    <p className="mt-2 text-xs text-slate-500">Drop a file here or use the upload button. Removing it from this form will not delete a shared file.</p>
    {message && <p role="status" className="mt-2 text-xs font-bold text-teal-700">{message}</p>}
    {error && <p role="alert" className="mt-2 text-xs font-bold text-red-700">{error}</p>}
  </div>;
}

export type GalleryPhoto = { src: string; alt: string; width: number; height: number };

function GalleryThumbnail({ photo }: { photo: GalleryPhoto }) {
  const [preview, setPreview] = useState(photo.src.startsWith("media:") ? "" : photo.src);
  useEffect(() => {
    if (!photo.src.startsWith("media:")) return;
    const controller = new AbortController();
    fetch(`/api/admin/media?id=${encodeURIComponent(photo.src.slice(6))}`, { signal: controller.signal, cache: "no-store" })
      .then(async response => response.ok ? await response.json() as { url?: string } : null)
      .then(asset => setPreview(asset?.url ?? ""))
      .catch(() => undefined);
    return () => controller.abort();
  }, [photo.src]);
  return <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-slate-100">
    {preview ? <Image src={preview} alt={photo.alt || "Gallery photo"} fill sizes="(max-width: 640px) 45vw, 180px" className="object-contain" unoptimized={preview.includes("/storage/v1/object/sign/")} /> : <div className="grid h-full place-items-center text-xs text-slate-500">Preview unavailable</div>}
  </div>;
}

/** Several photos, using the same protected upload endpoint and save coordination as single fields. */
export function GalleryUpload({ photos, onChange, label }: { photos: GalleryPhoto[]; onChange: (photos: GalleryPhoto[]) => void; label: string }) {
  const context = useContext(UploadContext);
  const id = useRef(crypto.randomUUID()).current;
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [progress, setProgress] = useState("");

  async function upload(files: FileList | File[]) {
    if (busy || !files.length) return;
    setBusy(true);
    context?.setUploading(id, true);
    setError("");
    setMessage("");
    const selected = Array.from(files);
    const uploaded: Array<GalleryPhoto | undefined> = new Array(selected.length);
    try {
      for (const file of selected) {
        if (!["image/jpeg", "image/png", "image/webp", "image/avif"].includes(file.type)) throw new Error(`${file.name}: choose a JPEG, PNG, WebP, or AVIF image.`);
        if (file.size > 1024 * 1024) throw new Error(`${file.name}: images must be 1 MB or smaller.`);
      }
      let next = 0;
      let completed = 0;
      async function uploadNext() {
        while (next < selected.length) {
          const index = next++;
          const file = selected[index];
          const form = new FormData();
          form.set("file", file);
          form.set("kind", "image");
          form.set("alt_text", `${label} gallery photo`);
          const response = await fetch("/api/admin/media", { method: "POST", body: form });
          const result = response.headers.get("content-type")?.includes("application/json")
            ? await response.json().catch(() => null) as { ok?: boolean; id?: string; width?: number; height?: number; message?: string } | null
            : null;
          if (!response.ok || !result?.ok || !result.id) throw new Error(result?.message ?? `${file.name}: upload failed (${response.status}).`);
          uploaded[index] = { src: `media:${result.id}`, alt: `${label} gallery photo`, width: result.width ?? 1600, height: result.height ?? 900 };
          setProgress(`Uploaded ${++completed} of ${selected.length} photos…`);
        }
      }
      setProgress(`Uploading 0 of ${selected.length} photos…`);
      const uploads = await Promise.allSettled(Array.from({ length: Math.min(3, selected.length) }, uploadNext));
      const failedUpload = uploads.find(result => result.status === "rejected");
      if (failedUpload?.status === "rejected") throw failedUpload.reason;
      setMessage(`${completed} ${completed === 1 ? "photo" : "photos"} uploaded. Save this record to attach them.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Upload failed. Try again.");
    } finally {
      const successful = uploaded.filter((photo): photo is GalleryPhoto => Boolean(photo));
      if (successful.length) onChange([...photos, ...successful]);
      if (successful.length && successful.length < selected.length) setMessage(`${successful.length} photos uploaded. They are ready to save; retry the remaining files.`);
      setProgress("");
      setBusy(false);
      context?.setUploading(id, false);
    }
  }

  return <section className={`min-w-0 rounded-xl border border-dashed p-4 ${dragging ? "border-science-500 bg-science-50" : "border-surface-border bg-slate-50/60"}`}
    onDragOver={event => { event.preventDefault(); setDragging(true); }}
    onDragLeave={() => setDragging(false)}
    onDrop={event => { event.preventDefault(); setDragging(false); void upload(event.dataTransfer.files); }}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h4 className="text-sm font-extrabold text-navy-950">Gallery</h4><p className="mt-1 text-xs text-slate-600">Upload several photos at once · JPEG, PNG, WebP, AVIF · 1 MB per photo</p></div>
      <button type="button" disabled={busy} onClick={() => input.current?.click()} className="min-h-11 rounded-lg bg-science-700 px-4 text-sm font-extrabold text-white disabled:opacity-50">{busy ? progress : "Upload photos"}</button>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple className="sr-only" tabIndex={-1} onChange={event => { if (event.target.files) void upload(event.target.files); event.target.value = ""; }} />
    </div>
    {photos.length > 0 && <div className="mt-4 grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4">{photos.map((photo, index) => <div key={`${photo.src}-${index}`} className="min-w-0 rounded-xl border border-surface-border bg-white p-2">
      <GalleryThumbnail photo={photo} />
      <div className="mt-2 flex items-center justify-between gap-2"><span className="truncate text-xs font-semibold text-slate-600">Photo {index + 1}</span><button type="button" disabled={busy} onClick={() => onChange(photos.filter((_, itemIndex) => itemIndex !== index))} className="min-h-10 rounded-lg px-2 text-xs font-bold text-red-700 hover:bg-red-50 disabled:opacity-50" aria-label={`Remove gallery photo ${index + 1}`}>Remove</button></div>
    </div>)}</div>}
    {!photos.length && <p className="mt-4 rounded-lg border border-dashed border-surface-border px-4 py-6 text-center text-sm text-slate-600">No photos uploaded yet. You can also drop photos here.</p>}
    {message && <p role="status" className="mt-3 text-xs font-bold text-teal-700">{message}</p>}
    {error && <p role="alert" className="mt-3 text-xs font-bold text-red-700">{error}{photos.length > 0 ? " Photos already shown remain attached." : ""}</p>}
  </section>;
}
