import { LKR_PER_USD, packageTotals } from './package-totals.js';

describe('packageTotals', () => {
  it('adds the online prices, converts to whole dollars, and notes pay-at-property items', () => {
    const totals = packageTotals([
      { payment: 'ONLINE', priceMinor: 2_700_000 },
      { payment: 'ONLINE', priceMinor: 1_200_000 },
      { payment: 'PROPERTY', priceMinor: null },
    ]);
    expect(totals.payOnline).toEqual({
      amountMinor: 3_900_000,
      currency: 'LKR',
    });
    // 39,000 rupees at 300 a dollar is 130 dollars.
    expect(LKR_PER_USD).toBe(300);
    expect(totals.payOnlineUsd).toEqual({
      amountMinor: 13_000,
      currency: 'USD',
    });
    expect(totals.hasPayAtProperty).toBe(true);
  });

  it('is zero for an empty itinerary', () => {
    expect(packageTotals([])).toEqual({
      payOnline: { amountMinor: 0, currency: 'LKR' },
      payOnlineUsd: { amountMinor: 0, currency: 'USD' },
      hasPayAtProperty: false,
    });
  });
});
