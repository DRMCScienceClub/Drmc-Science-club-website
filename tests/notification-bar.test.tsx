import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { NotificationBar, type SiteNotice } from "../src/components/layout/notification-bar";

const base: SiteNotice = {
  title: "Volunteer recruitment",
  message: "Applications are open for this year's science festival.",
  tone: "announcement",
};

test("short notices retain category, title and message without a dead action", () => {
  const html = renderToStaticMarkup(<NotificationBar notice={base} />);
  assert.match(html, /Announcement/);
  assert.match(html, /Volunteer recruitment/);
  assert.match(html, /Applications are open/);
  assert.doesNotMatch(html, /<a /);
});

test("long linked notices keep complete content and an accessible action", () => {
  const message = "The application window closes after the orientation session. ".repeat(8);
  const html = renderToStaticMarkup(<NotificationBar notice={{ ...base, message, href: "/join", action: "Learn more" }} />);
  assert.match(html, /The application window closes after the orientation session/);
  assert.match(html, /href="\/join"/);
  assert.match(html, /Learn more/);
  assert.doesNotMatch(html, /line-clamp|truncate|overflow-hidden/);
});

test("all supported tones have readable text labels", () => {
  for (const [tone, label] of [["info", "Club notice"], ["announcement", "Announcement"], ["urgent", "Important update"]] as const) {
    const html = renderToStaticMarkup(<NotificationBar notice={{ ...base, tone }} />);
    assert.match(html, new RegExp(label));
  }
});
