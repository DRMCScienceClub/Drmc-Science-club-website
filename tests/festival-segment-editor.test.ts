import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { FestivalSegmentsField } from "../src/app/admin/_components/festival-programme-fields";

test("44 saved segments start collapsed with titles and distinct positions", () => {
  const segments = Array.from({ length: 44 }, (_, index) => ({
    slug: `event-${index + 1}`,
    title: index === 0 ? "" : index < 3 ? "Chess" : `Event ${index + 1}`,
    summary: `Summary ${index + 1}`,
  }));
  const html = renderToStaticMarkup(createElement(FestivalSegmentsField, { initialValue: JSON.stringify(segments) }));
  assert.match(html, /Untitled segment/);
  assert.equal((html.match(/aria-expanded="false"/g) ?? []).length, 44);
  assert.equal((html.match(/>Chess</g) ?? []).length, 2);
  assert.match(html, /Segment 44/);
  assert.equal((html.match(/id="segment-fields-/g) ?? []).length, 0);
  assert.match(html, /name="segments_json"/);
  assert.match(html, /Summary 44/);
});
