/** Festival dates are YYYY-MM-DD calendar dates recorded in Asia/Dhaka. */
function calendarDay(value: string | undefined): number | null {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(0);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(year, month - 1, day);
  if (date.getUTCFullYear() !== year || date.getUTCMonth() + 1 !== month || date.getUTCDate() !== day) return null;
  return date.getTime() / 86_400_000;
}

export function festivalDurationDays(startDate: string | undefined, endDate: string | undefined): number | null {
  const start = calendarDay(startDate);
  const end = calendarDay(endDate);
  if (start === null || end === null || end < start) return null;
  return end - start + 1;
}

export function festivalScheduleHeading(startDate: string | undefined, endDate: string | undefined): string {
  const days = festivalDurationDays(startDate, endDate);
  return days === null ? "Your festival schedule" : `A clear path through ${days} ${days === 1 ? "day" : "days"}.`;
}
