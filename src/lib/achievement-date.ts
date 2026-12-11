export type AchievementDate = { year?: number; month?: number; day?: number; displayOrder?: number; id: string };

function integer(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isInteger(value)) return value;
  if (typeof value === "string" && /^\d+$/.test(value.trim())) return Number(value);
  return undefined;
}

export function achievementDate(value: Record<string, unknown>, id: string): AchievementDate {
  const year = integer(value.achievement_year ?? value.year);
  const month = integer(value.achievement_month ?? value.month);
  const day = integer(value.achievement_day ?? value.day);
  const displayOrder = integer(value.displayOrder ?? value.display_order);
  if (!year || year < 1950 || year > 2200) return { id, displayOrder };
  if (!month || month < 1 || month > 12) return { id, year, displayOrder };
  if (!day) return { id, year, month, displayOrder };
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
    ? { id, year, month, day, displayOrder }
    : { id, year, month, displayOrder };
}

export function validateAchievementDate(yearText: string, monthText: string, dayText: string, published: boolean): Record<string, string[]> {
  const errors: Record<string, string[]> = {};
  const year = integer(yearText);
  const month = integer(monthText);
  const day = integer(dayText);
  if (published && !yearText) errors.achievement_year = ["Year is required for a published achievement."];
  else if (yearText && (!year || year < 1950 || year > 2200)) errors.achievement_year = ["Enter a year from 1950 to 2200."];
  if (monthText && (!month || month < 1 || month > 12)) errors.achievement_month = ["Enter a month from 1 to 12."];
  if (monthText && !yearText) errors.achievement_year = ["Enter a year before adding a month."];
  if (dayText && !monthText) errors.achievement_day = ["Enter a month before adding a day."];
  else if (dayText && (!day || day < 1 || day > 31)) errors.achievement_day = ["Enter a valid day."];
  else if (dayText && year && month && !errors.achievement_year && !errors.achievement_month) {
    const date = new Date(Date.UTC(year, month - 1, day!));
    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) errors.achievement_day = ["That day does not exist in the selected month and year."];
  }
  return errors;
}

export function formatAchievementDate(value: AchievementDate): string {
  if (!value.year) return "Year unknown";
  if (!value.month) return String(value.year);
  const month = new Intl.DateTimeFormat("en-GB", { month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2020, value.month - 1, 1)));
  return value.day ? `${value.day} ${month} ${value.year}` : `${month} ${value.year}`;
}

export function compareAchievements(a: AchievementDate, b: AchievementDate): number {
  if (a.year !== b.year) return (b.year ?? -1) - (a.year ?? -1);
  if (a.month !== b.month) return (b.month ?? -1) - (a.month ?? -1);
  if (a.day !== b.day) return (b.day ?? -1) - (a.day ?? -1);
  if (a.displayOrder !== b.displayOrder) return (a.displayOrder ?? Number.MAX_SAFE_INTEGER) - (b.displayOrder ?? Number.MAX_SAFE_INTEGER);
  return a.id.localeCompare(b.id);
}
