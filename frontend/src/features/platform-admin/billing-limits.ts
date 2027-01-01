// Limits of subscription billing, as the API enforces them (backend
// subscriptions/billing.rules.ts).
export const DEFAULT_TRIAL_DAYS = 14;
export const MAX_TRIAL_DAYS = 365;
export const MAX_PAID_MONTHS = 36;

// Limits of a plan (backend subscriptions/plan.rules.ts).
export const MAX_PLAN_LIMIT = 9999;
// A price as typed: digits, optionally a point and one or two decimals.
export const PLAN_PRICE_PATTERN = /^\d{1,7}(?:\.\d{1,2})?$/;

// A whole number within the range, or null.
export function wholeNumber(text: string, min: number, max: number): number | null {
  const value = Number(text.trim());
  return /^\d+$/.test(text.trim()) && value >= min && value <= max ? value : null;
}
