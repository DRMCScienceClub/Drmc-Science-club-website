import assert from "node:assert/strict";
import { test } from "node:test";
import { displayScheduleTime, storeScheduleTime, storeTwentyFourHourTime } from "../src/lib/schedule-time-display";

test("schedule editor displays stored Dhaka times in 12-hour format", () => {
  assert.deepEqual(displayScheduleTime("00:00"), { text: "12:00", meridiem: "AM" });
  assert.deepEqual(displayScheduleTime("12:00"), { text: "12:00", meridiem: "PM" });
  assert.deepEqual(displayScheduleTime("16:45"), { text: "04:45", meridiem: "PM" });
});

test("typed AM/PM times return the existing 24-hour storage format", () => {
  assert.equal(storeScheduleTime("12:00", "AM"), "00:00");
  assert.equal(storeScheduleTime("12:00", "PM"), "12:00");
  assert.equal(storeScheduleTime("4:45", "PM"), "16:45");
  assert.equal(storeScheduleTime("09:30", "AM"), "09:30");
  assert.equal(storeScheduleTime("13:00", "PM"), null);
  assert.equal(storeScheduleTime("11:60", "AM"), null);
  assert.equal(storeTwentyFourHourTime("16:45"), "16:45");
  assert.equal(storeTwentyFourHourTime("24:00"), null);
});
