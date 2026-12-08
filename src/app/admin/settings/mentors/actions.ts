"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Mentor } from "@/lib/mentors";
import { mentorSchema } from "@/lib/mentors-schema";
import { validateMediaBytes } from "@/lib/media/validation";

export type MentorSaveResult = { ok?: boolean; message?: string; fieldErrors?: Record<string, string[]>; saved?: Mentor };

function invalidateMentors() {
  revalidateTag("settings:homepage_mentors", { expire: 0 });
  revalidateTag("content:homepage_mentors", { expire: 0 });
  revalidatePath("/");
  revalidatePath("/admin/settings/mentors");
}

export async function saveMentorAction(_previous: MentorSaveResult, formData: FormData): Promise<MentorSaveResult> {
  const identity = await requireRole(["super_admin", "editor"], "/admin/settings/mentors");
  const parsed = mentorSchema.safeParse(Object.fromEntries(
    ["position", "name", "role_title", "quote", "portrait_media_id", "portrait_x", "portrait_y", "display_order", "status"]
      .map((key) => [key, formData.get(key)]),
  ));
  if (!parsed.success) return { message: "Please correct the highlighted fields.", fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<string, string[]> };
  const value = parsed.data;
  const supabase = await createSupabaseServerClient();
  let portraitUrl: string | null = null;
  let privatePreview = false;
  if (value.portrait_media_id) {
    const { data: asset, error: assetError } = await supabase.from("media_assets")
      .select("id,mime_type,bucket,status,public_url,object_path")
      .eq("id", value.portrait_media_id).maybeSingle();
    if (assetError || !asset || !asset.mime_type.startsWith("image/") || !["cms-public", "cms-staging"].includes(asset.bucket)) {
      return { message: "Select a published image or upload a new portrait." };
    }
    if (asset.bucket === "cms-public" && asset.status === "published" && asset.public_url) {
      portraitUrl = asset.public_url;
    } else if (asset.bucket === "cms-staging" && asset.status === "draft") {
      if (value.status === "published") {
        const { data: file, error: downloadError } = await supabase.storage.from("cms-staging").download(asset.object_path);
        if (downloadError || !file) return { message: "The staged portrait could not be loaded." };
        const bytes = new Uint8Array(await file.arrayBuffer());
        const valid = validateMediaBytes(bytes, asset.mime_type);
        if (!valid.isImage) return { message: "Portraits must be images." };
        const publicPath = `media/${crypto.randomUUID()}.${valid.extension}`;
        const { error: uploadError } = await supabase.storage.from("cms-public").upload(publicPath, bytes, {
          cacheControl: "31536000", contentType: valid.mimeType, upsert: false,
        });
        if (uploadError) return { message: `Portrait could not be published: ${uploadError.message}` };
        portraitUrl = supabase.storage.from("cms-public").getPublicUrl(publicPath).data.publicUrl;
        const { error: mediaError } = await supabase.from("media_assets").update({
          bucket: "cms-public", object_path: publicPath, status: "published", public_url: portraitUrl, updated_by: identity.id,
        }).eq("id", asset.id);
        if (mediaError) return { message: `Portrait metadata could not be published: ${mediaError.message}` };
        // Old portraits and shared assets are never deleted. Staging cleanup is best effort.
        await supabase.storage.from("cms-staging").remove([asset.object_path]);
      } else {
        const { data: signed, error: signedError } = await supabase.storage.from("cms-staging").createSignedUrl(asset.object_path, 3600);
        if (signedError || !signed) return { message: "The private portrait preview could not be prepared." };
        portraitUrl = signed.signedUrl;
        privatePreview = true;
      }
    } else {
      return { message: "The selected portrait is unavailable. Upload a replacement or remove it." };
    }
  }
  const databasePortraitUrl = privatePreview ? null : portraitUrl;
  const { data, error } = await supabase.from("homepage_mentors").update({
    name: value.name, role_title: value.role_title, quote: value.quote,
    portrait_media_id: value.portrait_media_id || null, portrait_url: databasePortraitUrl,
    portrait_x: value.portrait_x, portrait_y: value.portrait_y,
    display_order: value.display_order, status: value.status, updated_by: identity.id,
    updated_at: new Date().toISOString(),
  }).eq("position", value.position).select("position,name,role_title,quote,portrait_media_id,portrait_url,portrait_x,portrait_y,display_order,status").single();
  if (error) return { message: `Mentor could not be saved: ${error.message}` };
  invalidateMentors();
  return { ok: true, message: value.status === "published" ? "Published entry saved." : "Draft entry saved.", saved: { ...(data as Mentor), portrait_url: portraitUrl } };
}

export async function setMentorsEnabledAction(enabled: boolean): Promise<{ ok: boolean; message: string }> {
  const identity = await requireRole(["super_admin", "editor"], "/admin/settings/mentors");
  if (!z.boolean().safeParse(enabled).success) return { ok: false, message: "Invalid section setting." };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("site_settings").upsert({
    key: "homepage_mentors_enabled", value: { enabled }, description: "Show published homepage mentors.", updated_by: identity.id,
  }, { onConflict: "key" });
  if (error) return { ok: false, message: `Section setting could not be saved: ${error.message}` };
  invalidateMentors();
  return { ok: true, message: enabled ? "Homepage mentor section enabled." : "Homepage mentor section disabled." };
}
