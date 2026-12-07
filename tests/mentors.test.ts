import assert from "node:assert/strict";
import test from "node:test";
import { mentorSort, type Mentor } from "../src/lib/mentors";
import { mentorSchema } from "../src/lib/mentors-schema";

const entry = {
  position: "principal", name: "", role_title: "", quote: "", portrait_media_id: "",
  portrait_x: 50, portrait_y: 35, display_order: 1, status: "draft",
};

test("incomplete mentor entries can remain drafts, but cannot publish", () => {
  assert.equal(mentorSchema.safeParse(entry).success, true);
  assert.equal(mentorSchema.safeParse({ ...entry, status: "published" }).success, false);
  assert.equal(mentorSchema.safeParse({ ...entry, name: "Name", role_title: "Principal", quote: "A short quote", status: "published" }).success, true);
});

test("quote length, portrait position, and display order are bounded", () => {
  assert.equal(mentorSchema.safeParse({ ...entry, quote: "x".repeat(281) }).success, true);
  assert.equal(mentorSchema.safeParse({ ...entry, quote: "x".repeat(10_001) }).success, false);
  assert.equal(mentorSchema.safeParse({ ...entry, portrait_y: 101 }).success, false);
  assert.equal(mentorSchema.safeParse({ ...entry, display_order: 4 }).success, false);
});

test("display order has a stable position fallback", () => {
  const rows = [
    { ...entry, position: "moderator", display_order: 1 },
    { ...entry, position: "principal", display_order: 1 },
    { ...entry, position: "chief_moderator", display_order: 2 },
  ] as Mentor[];
  assert.deepEqual(rows.toSorted(mentorSort).map((row) => row.position), ["principal", "moderator", "chief_moderator"]);
});
