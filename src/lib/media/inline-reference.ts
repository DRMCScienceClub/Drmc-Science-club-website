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
    // The old staging file is detached after promotion. Public objects are never deleted here.
    await supabase.storage.from("cms-staging").remove([asset.object_path]);
    return publicUrl;
  }

  async function walk(value: unknown): Promise<unknown> {
    if (typeof value === "string") return publishReference(value);
    if (Array.isArray(value)) {
      const items = [];
      for (const item of value) items.push(await walk(item));
      return items;
    }
    if (value && typeof value === "object") {
      const entries: Array<[string, unknown]> = [];
      for (const [key, item] of Object.entries(value)) entries.push([key, await walk(item)]);
      return Object.fromEntries(entries);
    }
    return value;
  }

  for (const [key, value] of Object.entries(resolved)) {
    if (typeof value !== "string") continue;
    if (key.endsWith("_json") && value.trim()) {
      resolved[key] = JSON.stringify(await walk(JSON.parse(value)));
    } else {
      resolved[key] = await publishReference(value);
    }
  }
  return resolved;
}
