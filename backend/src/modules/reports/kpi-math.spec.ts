import {
  changeRatio,
  dailySeries,
  kpiValue,
  totals,
  type DayFacts,
} from './kpi-math.js';

const lkr = (rupees: number) => ({
  currency: 'LKR',
  amountMinor: rupees * 100,
});
const day = (
  date: string,
  roomTypeId: string,
  available: number,
  sold: number,
  revenue = [lkr(0)],
): DayFacts => ({ date, roomTypeId, available, sold, revenue });

// Deluxe: 2 units, 1 sold at 20,000. Standard: 3 units, 3 sold at 12,000 each.
const facts = [
  day('2026-12-01', 'deluxe', 2, 1, [lkr(20_000)]),
  day('2026-12-01', 'standard', 3, 3, [lkr(36_000)]),
];

describe('KPIs', () => {
  const sum = totals(facts);

  it('works out occupancy, ADR, RevPAR and room nights', () => {
    expect(kpiValue('occupancy', sum)).toEqual({ kind: 'ratio', ratio: 0.8 });
    expect(kpiValue('adr', sum)).toEqual({
      kind: 'money',
      amounts: [lkr(14_000)],
    });
    expect(kpiValue('revpar', sum)).toEqual({
      kind: 'money',
      amounts: [lkr(11_200)],
    });
    expect(kpiValue('roomNightsSold', sum)).toEqual({
      kind: 'count',
      count: 4,
    });
  });

  it('keeps each currency separate, LKR first', () => {
    const mixed = totals([
      day('2026-12-01', 'deluxe', 2, 2, [
        { currency: 'USD', amountMinor: 24_000 },
        lkr(20_000),
      ]),
    ]);
    expect(kpiValue('adr', mixed)).toEqual({
      kind: 'money',
      amounts: [lkr(10_000), { currency: 'USD', amountMinor: 12_000 }],
    });
  });

  it('has no ratio or money without units or sales', () => {
    const none = totals([]);
    expect(kpiValue('occupancy', none)).toEqual({ kind: 'ratio', ratio: 0 });
    expect(kpiValue('adr', none)).toEqual({ kind: 'money', amounts: [] });
  });

  it('compares with the earlier period, or not at all when there is nothing to compare', () => {
    const before = totals([
      day('2026-11-01', 'deluxe', 2, 0),
      day('2026-11-01', 'standard', 3, 3, [lkr(36_000)]),
    ]);
    expect(
      changeRatio(
        kpiValue('occupancy', sum),
        kpiValue('occupancy', before),
        before,
      ),
    ).toBe(0.3333);
    expect(
      changeRatio(
        kpiValue('occupancy', sum),
        kpiValue('occupancy', totals([])),
        totals([]),
      ),
    ).toBeNull();
  });

  it('gives one point per day, and none without data', () => {
    const days = ['2026-12-01', '2026-12-02'];
    expect(dailySeries('occupancy', facts, days)).toEqual([0.8, 0]);
    expect(dailySeries('occupancy', [], days)).toEqual([]);
  });
});
