import { MINOR_UNITS } from '../../common/money.js';

// What a guest pays online for a package, worked out on the server so every
// screen shows the same figure. Prices are LKR; the USD figure is a guide.

// TODO(confirm): v8 leaves the exchange rate source open (config, manual entry
// or a feed). Until the team decides, a fixed rate rounded to whole dollars.
export const LKR_PER_USD = 300;

export type Money = { amountMinor: number; currency: 'LKR' | 'USD' };
export type PackageTotals = {
  payOnline: Money;
  payOnlineUsd: Money;
  hasPayAtProperty: boolean;
};

type PricedItem = { payment: 'ONLINE' | 'PROPERTY'; priceMinor: number | null };

export function packageTotals(items: PricedItem[]): PackageTotals {
  const lkrMinor = items.reduce(
    (sum, item) =>
      sum + (item.payment === 'ONLINE' ? (item.priceMinor ?? 0) : 0),
    0,
  );
  return {
    payOnline: { amountMinor: lkrMinor, currency: 'LKR' },
    payOnlineUsd: {
      amountMinor:
        Math.round(lkrMinor / LKR_PER_USD / MINOR_UNITS) * MINOR_UNITS,
      currency: 'USD',
    },
    hasPayAtProperty: items.some((item) => item.payment === 'PROPERTY'),
  };
}
