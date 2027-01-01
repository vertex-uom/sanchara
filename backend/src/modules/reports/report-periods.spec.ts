import { colomboToday, daysBetween, periodRanges } from './report-periods.js';

describe('periodRanges', () => {
  it('this month so far, against the same days of last month', () => {
    expect(periodRanges('this-month', '2026-03-31')).toEqual({
      current: { from: '2026-03-01', to: '2026-03-31' },
      previous: { from: '2026-02-01', to: '2026-02-28' },
      comparisonLabel: 'vs last month',
    });
  });

  it('last month in full, against the month before (across the year end)', () => {
    expect(periodRanges('last-month', '2027-01-10')).toMatchObject({
      current: { from: '2026-12-01', to: '2026-12-31' },
      previous: { from: '2026-11-01', to: '2026-11-30' },
    });
  });

  it('the last 30 days, against the 30 before', () => {
    expect(periodRanges('last-30-days', '2026-12-24')).toMatchObject({
      current: { from: '2026-11-25', to: '2026-12-24' },
      previous: { from: '2026-10-26', to: '2026-11-24' },
    });
  });

  it('this year so far, against the same days last year; 29 Feb counts as 28 Feb', () => {
    expect(periodRanges('year-to-date', '2028-02-29')).toMatchObject({
      current: { from: '2028-01-01', to: '2028-02-29' },
      previous: { from: '2027-01-01', to: '2027-02-28' },
    });
  });
});

describe('days', () => {
  it('lists every day inclusive', () => {
    expect(daysBetween({ from: '2026-12-30', to: '2027-01-02' })).toEqual([
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
    ]);
  });

  it('knows today in Sri Lanka', () => {
    expect(colomboToday(new Date('2026-12-24T18:29:00Z'))).toBe('2026-12-24');
    expect(colomboToday(new Date('2026-12-24T18:30:00Z'))).toBe('2026-12-25');
  });
});
