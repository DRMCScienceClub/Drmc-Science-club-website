import assert from "node:assert/strict";
import test from "node:test";
import { festivalDurationDays, festivalScheduleHeading } from "../src/lib/festival-duration";

test("counts Bangladesh festival calendar dates inclusively", () => {
  assert.equal(festivalDurationDays("2026-12-17", "2026-12-17"), 1);
  assert.equal(festivalScheduleHeading("2026-12-17", "2026-12-17"), "A clear path through 1 day.");
  assert.equal(festivalDurationDays("2026-12-17", "2026-12-19"), 3);
  assert.equal(festivalScheduleHeading("2026-12-17", "2026-12-19"), "A clear path through 3 days.");
  assert.equal(festivalDurationDays("2026-12-31", "2027-01-02"), 3);
  assert.equal(festivalDurationDays("2028-02-28", "2028-03-01"), 3);
});

test("does not guess when festival dates are missing, invalid or reversed", () => {
  for (const [start, end] of [
    [undefined, "2026-12-19"], ["2026-12-17", undefined],
    ["2026-02-30", "2026-03-01"], ["2026-12-19", "2026-12-17"],
    ["2026-12-17T00:00:00Z", "2026-12-19"],
  ] as const) {
    assert.equal(festivalDurationDays(start, end), null);
    assert.equal(festivalScheduleHeading(start, end), "Your festival schedule");
  }
});
