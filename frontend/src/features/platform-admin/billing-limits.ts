// Limits of subscription billing, as the API enforces them (backend
// subscriptions/billing.rules.ts).
export const DEFAULT_TRIAL_DAYS = 14;
export const MAX_TRIAL_DAYS = 365;
export const MAX_PAID_MONTHS = 36;

// A whole number within the range, or null.
export function wholeNumber(text: string, min: number, max: number): number | null {
  const value = Number(text.trim());
  return /^\d+$/.test(text.trim()) && value >= min && value <= max ? value : null;
}
