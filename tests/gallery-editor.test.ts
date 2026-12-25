import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { VisualStructuredDataField } from "../src/app/admin/_components/visual-structured-data-field";

test("saved gallery photos use the compact multi-upload editor", () => {
  const html = renderToStaticMarkup(createElement(VisualStructuredDataField, {
    resource: "festivals",
    initialValue: JSON.stringify({ gallery: [{ src: "/images/example.jpg", alt: "Existing photo", width: 800, height: 600 }] }),
    media: [],
  }));
  assert.match(html, /Upload photos/);
  assert.match(html, /multiple=""/);
  assert.match(html, /Photo 1/);
  assert.match(html, /Existing photo/);
  assert.doesNotMatch(html, /Image URL|Alternative text|Choose existing media|Width|Height/);
});
