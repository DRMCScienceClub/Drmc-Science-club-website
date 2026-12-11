import { getAdminIdentity } from "@/lib/auth";
import { MAX_MEDIA_BYTES, safeOriginalName, validateMediaBytes } from "@/lib/media/validation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function failure(message: string, status: number) {
  return Response.json({ ok: false, message }, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return failure("Cross-origin uploads are not allowed.", 403);
  const identity = await getAdminIdentity();
  if (!identity) return failure("Administrator sign-in is required.", 401);
  if (identity.role === "contributor") return failure("Editor access is required to publish portraits.", 403);
  if (Number(request.headers.get("content-length") ?? 0) > MAX_MEDIA_BYTES + 1024 * 1024) return failure("The upload exceeds 25 MB.", 413);

  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return failure("Choose a portrait image.", 400);
    const bytes = new Uint8Array(await file.arrayBuffer());
    const valid = validateMediaBytes(bytes, file.type || null);
    if (!valid.isImage) return failure("Portraits must be JPEG, PNG, WebP, or AVIF images.", 400);

    const supabase = await createSupabaseServerClient();
    const objectPath = `uploads/${identity.id}/${crypto.randomUUID()}.${valid.extension}`;
    const { error: uploadError } = await supabase.storage.from("cms-staging").upload(objectPath, bytes, {
      cacheControl: "3600", contentType: valid.mimeType, upsert: false,
    });
    if (uploadError) return failure(`Portrait upload failed: ${uploadError.message}`, 400);
    const originalName = safeOriginalName(file.name);
    const { data: asset, error: metadataError } = await supabase.from("media_assets").insert({
      bucket: "cms-staging", object_path: objectPath, original_name: originalName,
      mime_type: valid.mimeType, byte_size: bytes.length, alt_text: `Portrait uploaded for homepage mentor`,
      status: "draft", uploaded_by: identity.id, updated_by: identity.id,
    }).select("id").single();
    if (metadataError) {
      // Only remove the new object; an existing portrait is never touched.
      await supabase.storage.from("cms-staging").remove([objectPath]);
      return failure(`Portrait metadata could not be saved: ${metadataError.message}`, 400);
    }
    const { data: signed, error: signedError } = await supabase.storage.from("cms-staging").createSignedUrl(objectPath, 3600);
    if (signedError || !signed) return failure("Portrait uploaded but its preview could not be created. Refresh this editor to retry the preview.", 500);
    return Response.json({ ok: true, id: asset.id, url: signed.signedUrl }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return failure(error instanceof Error ? error.message : "Portrait upload failed.", 400);
  }
}
