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
