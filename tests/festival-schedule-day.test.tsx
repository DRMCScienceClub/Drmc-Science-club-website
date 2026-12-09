import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { FestivalScheduleDay } from "../src/app/(public)/festivals/[slug]/festival-schedule-day";
import type { FestivalScheduleDay as Day } from "../src/types/content";

function render(count: number, longTitle = false) {
  const day: Day = {
    date: "2026-12-09",
    label: "Wednesday",
    items: Array.from({ length: count }, (_, index) => ({
      time: `${String(9 + count - index).padStart(2, "0")}:00`,
      title: longTitle && index === 0 ? "A long scientific event title ".repeat(12) : `Event ${index + 1}`,
      venue: "Academic Building 3",
    })),
  };
  return renderToStaticMarkup(<FestivalScheduleDay day={day} dayNumber={1} />);
}

test("empty and short days keep natural height", () => {
  assert.match(render(0), /No events have been added/);
  for (const count of [1, 6]) {
    const html = render(count);
    assert.equal((html.match(/<li /g) ?? []).length, count);
    assert.doesNotMatch(html, /festival-schedule-events/);
  }
});

test("long days retain every event, sort by start time and expose keyboard scrolling", () => {
  const html = render(8, true);
  assert.equal((html.match(/<li /g) ?? []).length, 8);
  assert.match(html, /festival-schedule-events/);
  assert.match(html, /tabindex="0"/);
  assert.ok(html.indexOf("09:00") < html.indexOf("16:00"));
  assert.match(html, /A long scientific event title/);
  assert.ok(html.indexOf("Wednesday") < html.indexOf("festival-schedule-events"));
});
