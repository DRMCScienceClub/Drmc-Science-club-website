import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { validateMediaBytes } from "@/lib/media/validation";

const referencePattern = /^media:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

export function isInlineMediaReference(value: string) {
  return referencePattern.test(value);
}

/** Convert private staging references only when a record is actually published. */
export async function resolveInlineMediaValues(
  values: Record<string, unknown>,
  supabase: SupabaseClient,
  editorId: string,
) {
  const resolved = { ...values };
  const cache = new Map<string, string>();

  async function publishReference(value: string): Promise<string> {
    const match = referencePattern.exec(value);
    if (!match) return value;
    const id = match[1];
    const cached = cache.get(id);
    if (cached) return cached;
    const { data: asset, error } = await supabase.from("media_assets")
      .select("id,bucket,object_path,mime_type,status,public_url")
      .eq("id", id).maybeSingle();
    if (error || !asset) throw new Error("An uploaded file is unavailable. Upload it again or remove its reference.");
    if (asset.bucket === "cms-public" && asset.status === "published" && asset.public_url) {
      cache.set(id, asset.public_url);
      return asset.public_url;
    }
    if (asset.bucket !== "cms-staging" || asset.status !== "draft") {
      throw new Error("An uploaded file cannot be published in its current state.");
    }
    const { data: file, error: downloadError } = await supabase.storage.from("cms-staging").download(asset.object_path);
    if (downloadError || !file) throw new Error("An uploaded file could not be read from private staging.");
    const bytes = new Uint8Array(await file.arrayBuffer());
    const valid = validateMediaBytes(bytes, asset.mime_type);
    const publicPath = `media/${crypto.randomUUID()}.${valid.extension}`;
    const { error: uploadError } = await supabase.storage.from("cms-public").upload(publicPath, bytes, {
      cacheControl: "31536000", contentType: valid.mimeType, upsert: false,
    });
    if (uploadError) throw new Error(`The uploaded file could not be published: ${uploadError.message}`);
    const publicUrl = supabase.storage.from("cms-public").getPublicUrl(publicPath).data.publicUrl;
    const { error: updateError } = await supabase.from("media_assets").update({
      bucket: "cms-public", object_path: publicPath, status: "published", public_url: publicUrl,
      updated_by: editorId,
    }).eq("id", id);
    if (updateError) throw new Error(`Published file metadata could not be saved: ${updateError.message}`);
    cache.set(id, publicUrl);
    // Cleanup is best effort: a failed staging removal must not make a completed
    // promotion look like a failed save. Public objects are never deleted here.
    const { error: cleanupError } = await supabase.storage.from("cms-staging").remove([asset.object_path]);
    if (cleanupError) console.warn("Staging media cleanup failed after publication.");
    return publicUrl;
  }

  function collectReferences(value: unknown, ids: Set<string>) {
    if (typeof value === "string") {
      const match = referencePattern.exec(value);
      if (match) ids.add(match[1].toLowerCase());
    } else if (Array.isArray(value)) {
      for (const item of value) collectReferences(item, ids);
    } else if (value && typeof value === "object") {
      for (const item of Object.values(value)) collectReferences(item, ids);
    }
  }

  const parsedJson = new Map<string, unknown>();
  const ids = new Set<string>();
  for (const [key, value] of Object.entries(resolved)) {
    if (typeof value !== "string") continue;
    if (key.endsWith("_json") && value.trim()) {
      const parsed = JSON.parse(value);
      parsedJson.set(key, parsed);
      collectReferences(parsed, ids);
    } else {
      collectReferences(value, ids);
    }
  }

  // Each file needs several remote storage calls. Bound concurrency so a large
  // gallery does not turn a single save into dozens of serial network trips.
  const pending = [...ids];
  let next = 0;
  const promotions = await Promise.allSettled(Array.from({ length: Math.min(4, pending.length) }, async () => {
    while (next < pending.length) {
      const id = pending[next++];
      await publishReference(`media:${id}`);
    }
  }));
  const failedPromotion = promotions.find(result => result.status === "rejected");
  if (failedPromotion?.status === "rejected") throw failedPromotion.reason;

  function replaceReferences(value: unknown): unknown {
    if (typeof value === "string") {
      const match = referencePattern.exec(value);
      return match ? cache.get(match[1].toLowerCase()) ?? value : value;
    }
    if (Array.isArray(value)) return value.map(replaceReferences);
    if (value && typeof value === "object") {
      return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, replaceReferences(item)]));
    }
    return value;
  }

  for (const [key, value] of Object.entries(resolved)) {
    if (parsedJson.has(key)) resolved[key] = JSON.stringify(replaceReferences(parsedJson.get(key)));
    else if (typeof value === "string") resolved[key] = replaceReferences(value);
  }
  return resolved;
}
