import assert from "node:assert/strict";
import test from "node:test";
import { getCmsResource } from "../src/lib/cms/resources";
import { validateCmsForm } from "../src/lib/cms/validation";

const resource = getCmsResource("activities")!;

function formWithCover(cover: string) {
  const form = new FormData();
  form.set("title", "Local test activity");
  form.set("summary", "A locally tested activity.");
  form.set("category", "Workshop");
  form.set("event_status", "upcoming");
  form.set("status", "draft");
  form.set("cover_image_url", cover);
  return form;
}

test("CMS accepts a private media reference during draft editing", () => {
  const result = validateCmsForm(resource, formWithCover("media:123e4567-e89b-42d3-a456-426614174000"));
  assert.equal(result.success, true);
  if (result.success) assert.equal(result.data.cover_image_url, "media:123e4567-e89b-42d3-a456-426614174000");
});

test("CMS rejects malformed media references and allows detaching a file", () => {
  const invalid = validateCmsForm(resource, formWithCover("media:../other-file"));
  assert.equal(invalid.success, false);
  const detached = validateCmsForm(resource, formWithCover(""));
  assert.equal(detached.success, true);
  if (detached.success) assert.equal(detached.data.cover_image_url, "");
});
