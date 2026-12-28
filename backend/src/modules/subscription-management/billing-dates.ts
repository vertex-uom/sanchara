// Subscription dates as Sri Lanka calendar days ("2026-11-01").
// TODO(billing): v8 leaves the billing cycle open. Plans are priced monthly,
// so a subscription renews on the same day each month as it started.

import { isoDay, sriLankaDay } from '../../common/time/sri-lanka-time.js';

// Kept under this name for callers; see common/time.
export const colomboDay = sriLankaDay;

const daysIn = (year: number, monthIndex: number) =>
  new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();

// The first monthly anniversary of `startedAt` after the day of `after`.
// A start on the 31st renews on the last day of shorter months.
export function nextRenewal(startedAt: Date, after: Date): string {
  const [startYear, startMonth, startDay] = colomboDay(startedAt)
    .split('-')
    .map(Number);
  const afterDay = colomboDay(after);
  for (let months = 1; ; months += 1) {
    const index = startMonth - 1 + months;
    const year = startYear + Math.floor(index / 12);
    const month = index % 12;
    const candidate = isoDay(
      new Date(Date.UTC(year, month, Math.min(startDay, daysIn(year, month)))),
    );
    if (candidate > afterDay) return candidate;
  }
}
