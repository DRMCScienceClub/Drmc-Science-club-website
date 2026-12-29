import assert from "node:assert/strict";
import test from "node:test";
import { publishedSegmentResults } from "../src/lib/festival-results";
import type { FestivalResult, FestivalSegment } from "../src/types/content";

const math = { slug: "math-olympiad", title: "Math Olympiad" } as FestivalSegment;
const physics = { slug: "physics-olympiad", title: "Physics Olympiad" } as FestivalSegment;
const result = (segmentSlug: string, status: "draft" | "published") =>
  ({ segmentSlug, segment: segmentSlug, status, recipient: "Participant" }) as FestivalResult;

test("a segment with only draft results has no public results", () => {
  assert.equal(publishedSegmentResults([result(math.slug, "draft")], math).length, 0);
});

test("published results remain visible for their own segment", () => {
  assert.equal(publishedSegmentResults([result(math.slug, "published")], math).length, 1);
});

test("mixed festival results expose only the segment with published results", () => {
  const results = [result(math.slug, "draft"), result(physics.slug, "published")];
  assert.equal(publishedSegmentResults(results, math).length, 0);
  assert.equal(publishedSegmentResults(results, physics).length, 1);
});
