export function linkedResultForRegistration<T extends { registration_id?: unknown }>(rows: T[], registrationId: string): T | undefined {
  return rows.find((row) => row.registration_id === registrationId);
}

export function registrationSearchPage<T>(rows: T[], pageSize = 30) {
  return { rows: rows.slice(0, pageSize), hasMore: rows.length > pageSize };
}
