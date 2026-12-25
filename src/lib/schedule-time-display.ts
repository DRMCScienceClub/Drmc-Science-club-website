export type Meridiem = "AM" | "PM";

export function displayScheduleTime(value: string): { text: string; meridiem: Meridiem } {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  if (!match) return { text: value, meridiem: "AM" };
  const hour = Number(match[1]);
  return { text: `${String(hour % 12 || 12).padStart(2, "0")}:${match[2]}`, meridiem: hour >= 12 ? "PM" : "AM" };
}

export function storeScheduleTime(text: string, meridiem: Meridiem): string | null {
  const match = /^(0?[1-9]|1[0-2]):([0-5]\d)$/.exec(text.trim());
  if (!match) return null;
  const hour = Number(match[1]) % 12 + (meridiem === "PM" ? 12 : 0);
  return `${String(hour).padStart(2, "0")}:${match[2]}`;
}

export function storeTwentyFourHourTime(text: string): string | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(text.trim());
  return match ? `${match[1]}:${match[2]}` : null;
}
