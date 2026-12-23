import assert from "node:assert/strict";
import test from "node:test";
import { linkedResultForRegistration, registrationSearchPage } from "../src/lib/result-registration-selection";

test("an individual registration selects only its own saved result", () => {
  const rows = [
    { id: "result-a", registration_id: "person-a" },
    { id: "result-b", registration_id: "person-b" },
  ];
  assert.equal(linkedResultForRegistration(rows, "person-b")?.id, "result-b");
  assert.equal(linkedResultForRegistration(rows, "person-c"), undefined);
});

test("a later search page keeps its own registration IDs", () => {
  const first = Array.from({ length: 31 }, (_, index) => ({ id: `person-${index}` }));
  const page = registrationSearchPage(first);
  assert.equal(page.rows.length, 30);
  assert.equal(page.hasMore, true);
  assert.equal(registrationSearchPage(first.slice(30)).rows[0].id, "person-30");
});
