// What a platform admin may change about a plan, as pure functions.

// The highest monthly price, in minor units (500,000.00). Keeps an invoice for
// the most months payable at once within a 32-bit amount.
export const MAX_PLAN_PRICE_MINOR = 50_000_000;
// The highest limit on properties, units or staff accounts.
export const MAX_PLAN_LIMIT = 9999;

// A price as people type it: digits, optionally a point and one or two decimals.
export const PLAN_PRICE_PATTERN = /^\d{1,7}(?:\.\d{1,2})?$/;

// Plan prices are in currencies with two minor digits (LKR today).
const MINOR_PER_UNIT = 100;

// "6900" → 690000, "6900.5" → 690050. Null when it isn't a price or is above
// the maximum.
export function parsePlanPrice(text: string): number | null {
  const value = text.trim();
  if (!PLAN_PRICE_PATTERN.test(value)) return null;
  const [whole, decimals = ''] = value.split('.');
  const minor = Number(whole) * MINOR_PER_UNIT + Number(decimals.padEnd(2, '0'));
  return minor <= MAX_PLAN_PRICE_MINOR ? minor : null;
}

// 690000 → "6900", 690050 → "6900.50": the price as parsePlanPrice reads it,
// for a form (clients never convert money themselves).
export function planPriceText(minor: number): string {
  const whole = Math.floor(minor / MINOR_PER_UNIT);
  const decimals = minor % MINOR_PER_UNIT;
  return decimals === 0 ? String(whole) : `${whole}.${String(decimals).padStart(2, '0')}`;
}

// The parts of a plan an admin changes. A null limit means no limit.
export type PlanTerms = {
  monthlyPriceMinor: number;
  propertyLimit: number | null;
  unitLimit: number | null;
  staffLimit: number | null;
};

export type PlanChanges = { [Field in keyof PlanTerms]?: { from: number | null; to: number | null } };

const TERMS: readonly (keyof PlanTerms)[] = ['monthlyPriceMinor', 'propertyLimit', 'unitLimit', 'staffLimit'];

export const termsOf = (plan: PlanTerms): PlanTerms => ({
  monthlyPriceMinor: plan.monthlyPriceMinor,
  propertyLimit: plan.propertyLimit,
  unitLimit: plan.unitLimit,
  staffLimit: plan.staffLimit,
});

// Only the fields that differ; empty when nothing changes.
export function planChanges(before: PlanTerms, after: PlanTerms): PlanChanges {
  const changes: PlanChanges = {};
  for (const field of TERMS) {
    if (before[field] !== after[field]) changes[field] = { from: before[field], to: after[field] };
  }
  return changes;
}

// Audit entries identify what changed by a UUID, and a plan's id is a small
// integer: plan 2 is recorded as 00000000-0000-0000-0000-000000000002.
export const planAuditId = (planId: number) => `00000000-0000-0000-0000-${String(planId).padStart(12, '0')}`;
