// Sri Lanka time (UTC+05:30, no daylight saving). Calendar days are written
// "YYYY-MM-DD"; the Back Office shows and filters by Sri Lanka days.

export const SRI_LANKA_UTC_OFFSET = '+05:30';
export const SRI_LANKA_UTC_OFFSET_MS = 5.5 * 60 * 60 * 1000;
export const DAY_MS = 24 * 60 * 60 * 1000;

// "YYYY-MM-DD" of a Date in UTC: right for @db.Date columns, which Prisma reads as UTC midnight.
export const isoDay = (date: Date) => date.toISOString().slice(0, 10);

// The Sri Lanka calendar day of a moment.
export const sriLankaDay = (moment: Date = new Date()) =>
  isoDay(new Date(moment.getTime() + SRI_LANKA_UTC_OFFSET_MS));

// The moment a Sri Lanka calendar day starts.
export const startOfSriLankaDay = (day: string) =>
  new Date(`${day}T00:00:00${SRI_LANKA_UTC_OFFSET}`);
