// Billing dates, as pure functions. A "day" is a Sri Lanka calendar date held
// as a UTC midnight, which is what a Postgres DATE column maps to.

export const DEFAULT_TRIAL_DAYS = 14;
export const MAX_TRIAL_DAYS = 365;
export const MAX_PAID_MONTHS = 36;

const DAY_MS = 24 * 60 * 60 * 1000;
// UTC+05:30, no daylight saving.
const COLOMBO_OFFSET_MS = 5.5 * 60 * 60 * 1000;

// The Sri Lanka calendar date of an instant.
export function colomboDay(now: Date): Date {
  const local = new Date(now.getTime() + COLOMBO_OFFSET_MS);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()));
}

export const addDays = (day: Date, days: number) => new Date(day.getTime() + days * DAY_MS);

// Calendar months. A day the target month lacks becomes its last day
// (31 Jan + 1 month = 28 Feb).
export function addMonths(day: Date, months: number): Date {
  const first = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth() + months, 1));
  const lastDay = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), Math.min(day.getUTCDate(), lastDay)));
}

// "2027-01-14".
export const toDateKey = (day: Date) => day.toISOString().slice(0, 10);

// Null unless the text is a real calendar date, "YYYY-MM-DD".
export function parseDateKey(text: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
  const day = new Date(`${text}T00:00:00.000Z`);
  return !Number.isNaN(day.getTime()) && toDateKey(day) === text ? day : null;
}

// Last day of a trial of `days` that starts on `startDay` (which counts as
// day 1). No trial (0 days) ends the day before, i.e. it is already over.
export const trialEnd = (startDay: Date, days: number) => addDays(startDay, days - 1);

export type AccessDates = { trialEndsOn: Date | null; paidUntil: Date | null };

// The last day with access: the later of the trial's end and the paid time's.
// Null when neither is set.
export function accessEndsOn({ trialEndsOn, paidUntil }: AccessDates): Date | null {
  if (!trialEndsOn) return paidUntil;
  if (!paidUntil) return trialEndsOn;
  return trialEndsOn > paidUntil ? trialEndsOn : paidUntil;
}

// The days a payment of `months` pays for: they start the day after the
// access already given, or today when that is over (or was never given).
export function paidPeriod(dates: AccessDates, today: Date, months: number): { start: Date; end: Date } {
  const current = accessEndsOn(dates);
  const start = current && current >= today ? addDays(current, 1) : today;
  return { start, end: addDays(addMonths(start, months), -1) };
}

export type BillingState =
  // The Owner hasn't accepted the invite; the trial hasn't started.
  | 'not-started'
  | 'trial'
  | 'paid'
  // The trial or the paid time is over and nothing newer was paid.
  | 'ended'
  // No trial and no payment on record (companies from before billing).
  | 'no-end-date';

export function billingState(dates: AccessDates, today: Date, setupPending: boolean): BillingState {
  if (dates.paidUntil && dates.paidUntil >= today) return 'paid';
  if (setupPending) return 'not-started';
  if (dates.trialEndsOn && dates.trialEndsOn >= today) return 'trial';
  return accessEndsOn(dates) ? 'ended' : 'no-end-date';
}

// "INV-000042".
export const invoiceNumber = (sequence: number) => `INV-${String(sequence).padStart(6, '0')}`;
