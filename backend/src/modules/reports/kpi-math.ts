// Hotel KPIs from daily figures. Pure functions, so they're easy to test and
// the data source can change (it's empty until reservations exist).
//   occupancy = nights sold / unit-nights available
//   ADR       = room revenue / nights sold          (per currency)
//   RevPAR    = room revenue / unit-nights available (per currency)

export type Money = { amountMinor: number; currency: string };

// One room type on one day: units that could be sold, nights sold, room revenue.
export type DayFacts = {
  date: string;
  roomTypeId: string;
  available: number;
  sold: number;
  revenue: Money[];
};

export const KPI_KEYS = [
  'occupancy',
  'adr',
  'revpar',
  'roomNightsSold',
] as const;
export type KpiKey = (typeof KPI_KEYS)[number];

export type KpiValue =
  | { kind: 'ratio'; ratio: number }
  | { kind: 'money'; amounts: Money[] }
  | { kind: 'count'; count: number };

type Totals = { available: number; sold: number; revenue: Map<string, number> };

// LKR first, then the rest alphabetically, so cards read the same every time.
const byCurrency = (a: string, b: string) =>
  a === 'LKR' ? -1 : b === 'LKR' ? 1 : a.localeCompare(b);
const round4 = (value: number) => Math.round(value * 10_000) / 10_000;

export function totals(facts: DayFacts[]): Totals {
  const sum: Totals = { available: 0, sold: 0, revenue: new Map() };
  for (const fact of facts) {
    sum.available += fact.available;
    sum.sold += fact.sold;
    for (const { currency, amountMinor } of fact.revenue)
      sum.revenue.set(currency, (sum.revenue.get(currency) ?? 0) + amountMinor);
  }
  return sum;
}

const perUnit = (revenue: Map<string, number>, divisor: number): Money[] =>
  divisor > 0
    ? [...revenue.entries()]
        .sort(([a], [b]) => byCurrency(a, b))
        .map(([currency, amount]) => ({
          currency,
          amountMinor: Math.round(amount / divisor),
        }))
    : [];

export function kpiValue(key: KpiKey, sum: Totals): KpiValue {
  switch (key) {
    case 'occupancy':
      return {
        kind: 'ratio',
        ratio: sum.available > 0 ? round4(sum.sold / sum.available) : 0,
      };
    case 'adr':
      return { kind: 'money', amounts: perUnit(sum.revenue, sum.sold) };
    case 'revpar':
      return { kind: 'money', amounts: perUnit(sum.revenue, sum.available) };
    case 'roomNightsSold':
      return { kind: 'count', count: sum.sold };
  }
}

// One number for comparing and charting; null when there's nothing comparable
// (no data, or money in more than one currency).
export function scalar(value: KpiValue): number | null {
  if (value.kind === 'ratio') return value.ratio;
  if (value.kind === 'count') return value.count;
  return value.amounts.length === 1 ? value.amounts[0].amountMinor : null;
}

// 0.12 = up 12%. Null when there's no earlier figure to compare with.
export function changeRatio(
  current: KpiValue,
  previous: KpiValue,
  previousTotals: Totals,
): number | null {
  if (previousTotals.available === 0 && previousTotals.sold === 0) return null;
  if (
    current.kind === 'money' &&
    previous.kind === 'money' &&
    current.amounts[0]?.currency !== previous.amounts[0]?.currency
  )
    return null;
  const now = scalar(current);
  const before = scalar(previous);
  if (now === null || before === null || before === 0) return null;
  return round4((now - before) / before);
}

// The KPI for each day, oldest first, for the sparkline. Empty without data.
export function dailySeries(
  key: KpiKey,
  facts: DayFacts[],
  days: string[],
): number[] {
  if (!facts.some((fact) => fact.available > 0 || fact.sold > 0)) return [];
  const byDay = new Map<string, DayFacts[]>();
  for (const fact of facts)
    byDay.set(fact.date, [...(byDay.get(fact.date) ?? []), fact]);
  return days.map(
    (day) => scalar(kpiValue(key, totals(byDay.get(day) ?? []))) ?? 0,
  );
}
