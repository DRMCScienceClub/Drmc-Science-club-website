import assert from "node:assert/strict";
import test from "node:test";
import { publicSchedule, resolveLegacySchedule, validateSchedule, type ScheduleDay } from "../src/lib/festival-schedule";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { FestivalScheduleField } from "../src/app/admin/_components/festival-programme-fields";

const segments = [{ id: "8d3738a9-4bdf-4c5f-b539-cc777455036a", slug: "chess", title: "Chess" }];
const day = (date: string, items: ScheduleDay["items"]): ScheduleDay => ({ date, label: date, items });

test("timed, repeated, continuous, festival-wide and unknown-time sessions", () => {
  const days = [
    day("2026-12-17", [
      { segmentId: segments[0].id, title: "Old name", startAt: "2026-12-17T09:00", endAt: "2026-12-17T10:00", kind: "session", venue: "Hall A" },
      { segmentId: segments[0].id, title: "Old name", startAt: "2026-12-17T14:00", endAt: "2026-12-17T15:00", kind: "session", venue: "Hall B" },
      { title: "Opening ceremony" },
    ]),
    day("2026-12-18", [
      { segmentId: segments[0].id, title: "Old name", startAt: "2026-12-18T09:00", endAt: "2026-12-19T16:00", kind: "continuous" },
    ]),
  ];
  assert.deepEqual(validateSchedule(days, segments), []);
  const visible = publicSchedule(days, [{ ...segments[0], title: "Renamed Chess" }]);
  assert.equal(visible[0].items[0].title, "Renamed Chess");
  assert.equal(visible[0].items[1].venue, "Hall B");
  assert.equal(visible[0].items[2].time, "Time to be announced");
  assert.equal(visible[1].items[0].endDate, "2026-12-19");
  assert.equal(visible.length, 2); // A continuous period is shown once, on its start day.
  assert.equal(publicSchedule([day("2026-12-20", [])], segments)[0].items.length, 0);
});

test("legacy slugs link only when exact; unknown slugs remain visible for review", () => {
  const days = [day("2026-12-17", [
    { title: "Chess", segmentSlug: "chess", time: "10:00" },
    { title: "Other", segmentSlug: "chess-typo", time: "11:00" },
  ])];
  const migrated = resolveLegacySchedule(days, segments);
  assert.equal(migrated[0].items[0].segmentId, segments[0].id);
  assert.equal(migrated[0].items[1].segmentId, undefined);
  assert.equal(migrated[0].items[1].needsReview, true);
  assert.equal(publicSchedule(migrated, segments)[0].items[1].title, "Other");
  assert.equal(resolveLegacySchedule(days, [segments[0], { ...segments[0], id: "8d3738a9-4bdf-4c5f-b539-cc777455036b" }])[0].items[0].needsReview, true);
});

test("reject invalid dates, reversed times, false cross-day sessions and exact duplicates", () => {
  assert.match(validateSchedule([day("2026-02-30", [{ title: "Opening" }])], segments)[0], /valid date/);
  const reversed = day("2026-12-17", [{ title: "Opening", startAt: "2026-12-17T12:00", endAt: "2026-12-17T11:00" }]);
  assert.match(validateSchedule([reversed], segments).join(" "), /end must be after start/);
  const crossDay = day("2026-12-17", [{ title: "Opening", startAt: "2026-12-17T12:00", endAt: "2026-12-18T11:00", kind: "session" }]);
  assert.match(validateSchedule([crossDay], segments).join(" "), /Continuous period/);
  const duplicate = day("2026-12-17", [{ title: "Opening" }, { title: "Opening" }]);
  assert.match(validateSchedule([duplicate], segments).join(" "), /duplicate/);
});

test("a start time can be saved without an end time; an end time needs a start", () => {
  assert.deepEqual(validateSchedule([day("2026-12-17", [{ title: "Prayer break", startAt: "2026-12-17T13:00" }])], segments), []);
  assert.match(validateSchedule([day("2026-12-17", [{ title: "Lunch break", endAt: "2026-12-17T14:00" }])], segments).join(" "), /start time/);
});

test("collapsed schedule day summarizes linked names and flags unmatched legacy slugs", () => {
  const html = renderToStaticMarkup(createElement(FestivalScheduleField, {
    initialValue: JSON.stringify([day("2026-12-17", [
      { title: "Old label", segmentSlug: "chess", time: "10:00" },
      { title: "Unmatched", segmentSlug: "wrong", time: "11:00" },
    ])]),
    segments,
  }));
  assert.match(html, /Chess/);
  assert.match(html, /Review link/);
  assert.match(html, /aria-expanded="false"/);
  assert.match(html, /2 events/);
  assert.doesNotMatch(html, /Segment slug<\/th>/);
});

test("new schedule starts with the configured festival dates", () => {
  const html = renderToStaticMarkup(createElement(FestivalScheduleField, {
    initialValue: "[]",
    segments,
    festivalStartsAt: "2026-12-17T09:00",
    festivalEndsAt: "2026-12-19T17:00",
  }));
  assert.match(html, /2026-12-17/);
  assert.match(html, /2026-12-18/);
  assert.match(html, /2026-12-19/);
  assert.match(html, /3 events|0 events/);
});
