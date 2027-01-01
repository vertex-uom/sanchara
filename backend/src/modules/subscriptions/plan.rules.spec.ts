import { MAX_PLAN_PRICE_MINOR, parsePlanPrice, planAuditId, planChanges, planPriceText, termsOf } from './plan.rules.js';

const STANDARD = { monthlyPriceMinor: 690000, propertyLimit: 3, unitLimit: 40, staffLimit: 5 };

describe('plan rules', () => {
  it('reads a price as typed into minor units', () => {
    expect(parsePlanPrice('6900')).toBe(690000);
    expect(parsePlanPrice(' 6900.5 ')).toBe(690050);
    expect(parsePlanPrice('6900.05')).toBe(690005);
    expect(parsePlanPrice('0')).toBe(0);
    expect(parsePlanPrice('500000')).toBe(MAX_PLAN_PRICE_MINOR);
  });

  it('refuses what is not a price, and a price above the maximum', () => {
    for (const text of ['', 'abc', '-1', '6,900', '6900.', '.50', '6900.505', '1e3', '500000.01', '9999999']) expect(parsePlanPrice(text)).toBeNull();
  });

  it('writes a price back the way it is read', () => {
    expect(planPriceText(690000)).toBe('6900');
    expect(planPriceText(690050)).toBe('6900.50');
    expect(planPriceText(5)).toBe('0.05');
    for (const minor of [0, 1, 99, 100, 690005, MAX_PLAN_PRICE_MINOR]) expect(parsePlanPrice(planPriceText(minor))).toBe(minor);
  });

  it('lists only the terms that differ', () => {
    expect(planChanges(STANDARD, { ...STANDARD })).toEqual({});
    expect(planChanges(STANDARD, { ...STANDARD, monthlyPriceMinor: 750000, staffLimit: null })).toEqual({
      monthlyPriceMinor: { from: 690000, to: 750000 },
      staffLimit: { from: 5, to: null },
    });
  });

  it('takes the terms of a plan and nothing else', () => {
    expect(termsOf({ ...STANDARD, code: 'STANDARD' } as typeof STANDARD)).toEqual(STANDARD);
  });

  it('gives each plan one audit id', () => {
    expect(planAuditId(2)).toBe('00000000-0000-0000-0000-000000000002');
    expect(planAuditId(12)).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
  });
});
