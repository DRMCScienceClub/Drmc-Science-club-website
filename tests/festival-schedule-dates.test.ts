import assert from "node:assert/strict";
import test from "node:test";
import { festivalScheduleDates } from "../src/lib/festival-schedule-dates";

test("schedule dates follow inclusive festival calendar dates in Dhaka", () => {
  assert.deepEqual(festivalScheduleDates("2026-12-17T09:00", "2026-12-19T17:00"), ["2026-12-17", "2026-12-18", "2026-12-19"]);
  assert.deepEqual(festivalScheduleDates("2026-12-31T09:00", "2027-01-01T17:00"), ["2026-12-31", "2027-01-01"]);
  assert.deepEqual(festivalScheduleDates("2026-12-17T09:00", "2026-12-17T17:00"), ["2026-12-17"]);
  assert.deepEqual(festivalScheduleDates("2026-02-30T09:00", "2026-03-01T17:00"), []);
  assert.deepEqual(festivalScheduleDates("2026-12-19T09:00", "2026-12-17T17:00"), []);
});
