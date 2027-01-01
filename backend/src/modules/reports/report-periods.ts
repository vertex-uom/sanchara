import {
  DAY_MS,
  isoDay,
  sriLankaDay,
} from '../../common/time/sri-lanka-time.js';

// KPI periods as Sri Lanka calendar days ("YYYY-MM-DD", both ends inclusive),
// each with the period it's compared against.
// TODO(confirm): v8 has not defined the KPI periods or their comparisons.

export const KPI_PERIODS = [
  'this-month',
  'last-month',
  'last-30-days',
  'year-to-date',
] as const;
export type KpiPeriod = (typeof KPI_PERIODS)[number];

export type DayRange = { from: string; to: string };
export type PeriodRanges = {
  current: DayRange;
  previous: DayRange;
  comparisonLabel: string;
};

// Today in Sri Lanka; see common/time.
export const colomboToday = (now = new Date()) => sriLankaDay(now);

const iso = (year: number, monthIndex: number, day: number) =>
  isoDay(new Date(Date.UTC(year, monthIndex, day)));
const lastDay = (year: number, monthIndex: number) =>
  new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
const parts = (day: string) =>
  day.split('-').map(Number) as [number, number, number];
export const addDays = (day: string, days: number) =>
  isoDay(new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS));

// Every day from `from` to `to`, inclusive.
export function daysBetween({ from, to }: DayRange): string[] {
  const days: string[] = [];
  for (let day = from; day <= to; day = addDays(day, 1)) days.push(day);
  return days;
}

export function periodRanges(period: KpiPeriod, today: string): PeriodRanges {
  const [year, month, day] = parts(today);
  const monthIndex = month - 1;
  switch (period) {
    // So far this month, against the same days of last month.
    case 'this-month':
      return {
        current: { from: iso(year, monthIndex, 1), to: today },
        previous: {
          from: iso(year, monthIndex - 1, 1),
          to: iso(
            year,
            monthIndex - 1,
            Math.min(day, lastDay(year, monthIndex - 1)),
          ),
        },
        comparisonLabel: 'vs last month',
      };
    case 'last-month':
      return {
        current: {
          from: iso(year, monthIndex - 1, 1),
          to: iso(year, monthIndex, 0),
        },
        previous: {
          from: iso(year, monthIndex - 2, 1),
          to: iso(year, monthIndex - 1, 0),
        },
        comparisonLabel: 'vs previous month',
      };
    case 'last-30-days':
      return {
        current: { from: addDays(today, -29), to: today },
        previous: { from: addDays(today, -59), to: addDays(today, -30) },
        comparisonLabel: 'vs previous 30 days',
      };
    // So far this year, against the same days last year (29 Feb counts as 28 Feb).
    case 'year-to-date':
      return {
        current: { from: iso(year, 0, 1), to: today },
        previous: {
          from: iso(year - 1, 0, 1),
          to: iso(
            year - 1,
            monthIndex,
            Math.min(day, lastDay(year - 1, monthIndex)),
          ),
        },
        comparisonLabel: 'vs same period last year',
      };
  }
}
