// datetime-local values in the festival editor already represent Asia/Dhaka wall time.
// Work with their calendar dates directly, without converting them through the browser timezone.
export function festivalScheduleDates(startsAt: string, endsAt: string): string[] {
  const start = startsAt.slice(0, 10);
  const end = endsAt.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) return [];
  const startTime = Date.parse(`${start}T00:00:00Z`);
  const endTime = Date.parse(`${end}T00:00:00Z`);
  if (!Number.isFinite(startTime) || !Number.isFinite(endTime) || endTime < startTime || endTime - startTime > 30 * 86400000) return [];
  const dates: string[] = [];
  for (let time = startTime; time <= endTime; time += 86400000) dates.push(new Date(time).toISOString().slice(0, 10));
  return dates[0] === start && dates.at(-1) === end ? dates : [];
}
