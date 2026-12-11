import assert from "node:assert/strict";
import { test } from "node:test";
import { achievementDate, compareAchievements, formatAchievementDate, validateAchievementDate } from "../src/lib/achievement-date";

test("formats only the date precision that is known", () => {
  assert.equal(formatAchievementDate(achievementDate({ year: 2026 }, "a")), "2026");
  assert.equal(formatAchievementDate(achievementDate({ year: 2026, month: 5 }, "b")), "May 2026");
  assert.equal(formatAchievementDate(achievementDate({ year: 2026, month: 5, day: 12 }, "c")), "12 May 2026");
  assert.equal(formatAchievementDate(achievementDate({}, "d")), "Year unknown");
});

test("validates year, month, day, and leap years", () => {
  assert.deepEqual(validateAchievementDate("2024", "2", "29", true), {});
  assert.ok(validateAchievementDate("2025", "2", "29", true).achievement_day);
  assert.ok(validateAchievementDate("2026", "4", "31", true).achievement_day);
  assert.ok(validateAchievementDate("", "", "12", false).achievement_day);
  assert.ok(validateAchievementDate("", "", "", true).achievement_year);
  assert.deepEqual(validateAchievementDate("", "", "", false), {});
});

test("orders full dataset before taking a preview or page", () => {
  const rows = [
    { id: "z", year: undefined, displayOrder: 0 },
    { id: "a", year: 2025, month: 12, day: 1 },
    { id: "b", year: 2026 },
    { id: "c", year: 2026, month: 5 },
    { id: "d", year: 2026, month: 5, day: 12, displayOrder: 2 },
    { id: "e", year: 2026, month: 5, day: 12, displayOrder: 1 },
    { id: "f", year: 2026, month: 5, day: 12, displayOrder: 1 },
    { id: "y", year: undefined, displayOrder: 1 },
  ];
  assert.deepEqual(rows.sort(compareAchievements).map((row) => row.id), ["e", "f", "d", "c", "b", "a", "z", "y"]);
  assert.deepEqual(rows.slice(0, 3).map((row) => row.id), ["e", "f", "d"]);
});

test("stored column precision takes priority over legacy JSON", () => {
  assert.deepEqual(achievementDate({ year: 2020, achievement_year: 2026, month: 1, achievement_month: 5, day: 3, achievement_day: 12 }, "x"),
    { id: "x", year: 2026, month: 5, day: 12, displayOrder: undefined });
});
