import { revalidatePath } from "next/cache";
import { getAdminIdentity } from "@/lib/auth";
import {
  MAX_MEDIA_BYTES,
  MAX_IMAGE_UPLOAD_BYTES,
  safeOriginalName,
  validateMediaBytes,
} from "@/lib/media/validation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { z } from "zod";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function textValue(formData: FormData, name: string, maximum: number) {
  return String(formData.get(name) ?? "").trim().slice(0, maximum);
}

function positiveDimension(value: FormDataEntryValue | null) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 && parsed <= 20_000
    ? parsed
    : null;
}

function jsonError(message: string, status: number) {
  return Response.json({ ok: false, message }, { status, headers: {"Cache-Control":"private, no-store"} });
}

export async function GET(request: Request) {
  const identity = await getAdminIdentity();
  if (!identity) return jsonError("Administrator sign-in is required.", 401);
  const id = new URL(request.url).searchParams.get("id");
  if (!z.uuid().safeParse(id).success) return jsonError("Invalid media reference.", 400);
  const supabase = await createSupabaseServerClient();
  const { data: asset, error } = await supabase.from("media_assets")
    .select("id,bucket,object_path,original_name,mime_type,status,public_url,width,height,alt_text")
    .eq("id", id).maybeSingle();
  if (error || !asset) return jsonError("Media is unavailable.", 404);
  let url = asset.public_url;
  if (asset.bucket === "cms-staging") {
    const { data, error: signedError } = await supabase.storage.from("cms-staging").createSignedUrl(asset.object_path, 3600);
    if (signedError || !data) return jsonError("Media preview is unavailable.", 503);
    url = data.signedUrl;
  }
  return Response.json({ ok: true, id: asset.id, url, name: asset.original_name,
    mimeType: asset.mime_type, width: asset.width, height: asset.height, altText: asset.alt_text,
    status: asset.status }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  const requestUrl = new URL(request.url);
  const origin = request.headers.get("origin");
  if (origin && origin !== requestUrl.origin) {
    return jsonError("Cross-origin uploads are not allowed.", 403);
  }

  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > MAX_MEDIA_BYTES + 1024 * 1024) {
    return jsonError("The upload exceeds the 25 MB limit.", 413);
  }

  const identity = await getAdminIdentity();
  if (!identity) {
    if (!isSupabaseConfigured()) return jsonError("Administrator sign-in is not configured.", 401);
    const supabase = await createSupabaseServerClient();
    const {data} = await supabase.auth.getUser();
    return jsonError(data.user ? "Administrator access is required." : "Sign in to upload media.", data.user ? 403 : 401);
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) return jsonError("Choose a file to upload.", 400);

    const bytes = new Uint8Array(await file.arrayBuffer());
    const validated = validateMediaBytes(bytes, file.type || null, MAX_IMAGE_UPLOAD_BYTES);
    const kind = textValue(formData, "kind", 12);
    if (kind === "image" && !validated.isImage) return jsonError("This field needs an image.", 400);
    if (kind === "document" && validated.mimeType !== "application/pdf") return jsonError("This field needs a PDF.", 400);
    const altText = textValue(formData, "alt_text", 240);
    if (validated.isImage && altText.length < 3) {
      return jsonError("Add useful alternative text for this image.", 400);
    }

    const caption = textValue(formData, "caption", 500);
    const credit = textValue(formData, "credit", 240);
    const width = validated.isImage ? positiveDimension(formData.get("width")) : null;
    const height = validated.isImage ? positiveDimension(formData.get("height")) : null;
    const objectPath = `uploads/${identity.id}/${crypto.randomUUID()}.${validated.extension}`;
    const supabase = await createSupabaseServerClient();

    const { error: uploadError } = await supabase.storage
      .from("cms-staging")
      .upload(objectPath, bytes, {
        cacheControl: "3600",
        contentType: validated.mimeType,
        upsert: false,
      });
    if (uploadError) {
      return jsonError(`Storage rejected the upload: ${uploadError.message}`, 400);
    }

    const { data: asset, error: metadataError } = await supabase
      .from("media_assets")
      .insert({
        bucket: "cms-staging",
        object_path: objectPath,
        original_name: safeOriginalName(file.name),
        mime_type: validated.mimeType,
        byte_size: bytes.length,
        width,
        height,
        alt_text: altText,
        caption,
        credit,
        status: "draft",
        uploaded_by: identity.id,
        updated_by: identity.id,
      })
      .select("id")
      .single();

    if (metadataError) {
      await supabase.storage.from("cms-staging").remove([objectPath]);
      return jsonError(`Media metadata could not be saved: ${metadataError.message}`, 400);
    }

    const { data: preview } = await supabase.storage.from("cms-staging").createSignedUrl(objectPath, 3600);
    revalidatePath("/admin/media");
    return Response.json({
      ok: true,
      id: asset.id,
      url: preview?.signedUrl ?? null,
      name: safeOriginalName(file.name),
      mimeType: validated.mimeType,
      width,
      height,
      message: "Upload complete. Save the record to attach this file.",
    }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : "The upload could not be processed.",
      400,
    );
  }
}
