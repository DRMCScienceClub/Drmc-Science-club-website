import assert from "node:assert/strict";
import test from "node:test";
import { breadcrumbData, validCalendarDate } from "../src/lib/seo";

test("breadcrumb URLs use the configured site origin and preserve hierarchy", () => {
  const data = breadcrumbData([
    { name: "Home", path: "/" },
    { name: "Festival", path: "/festivals/example" },
  ]);
  assert.equal(data["@type"], "BreadcrumbList");
  assert.deepEqual(data.itemListElement.map((item) => item.position), [1, 2]);
  assert.deepEqual(data.itemListElement.map((item) => item.item), [
    "https://www.drmcsc.org/", "https://www.drmcsc.org/festivals/example",
  ]);
});

test("event markup accepts only real complete calendar dates", () => {
  assert.equal(validCalendarDate("2028-02-29"), true);
  for (const value of ["2026-02-29", "2026-13-01", "2026-12-32", "2026-12", ""]) {
    assert.equal(validCalendarDate(value), false);
  }
});
