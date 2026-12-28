import { colomboDay, nextRenewal } from './billing-dates.js';

describe('colomboDay', () => {
  it('is the Sri Lanka calendar day (UTC+05:30)', () => {
    expect(colomboDay(new Date('2026-12-22T18:29:00Z'))).toBe('2026-12-22');
    expect(colomboDay(new Date('2026-12-22T18:30:00Z'))).toBe('2026-12-23');
  });
});

describe('nextRenewal', () => {
  const started = new Date('2026-10-15T04:00:00Z'); // 15 Oct in Sri Lanka

  it('is the next monthly anniversary after the given day', () => {
    expect(nextRenewal(started, new Date('2026-10-20T04:00:00Z'))).toBe(
      '2026-11-15',
    );
    expect(nextRenewal(started, new Date('2026-12-23T04:00:00Z'))).toBe(
      '2027-01-15',
    );
  });

  it('moves on once the anniversary day itself has come', () => {
    expect(nextRenewal(started, new Date('2026-11-14T04:00:00Z'))).toBe(
      '2026-11-15',
    );
    expect(nextRenewal(started, new Date('2026-11-15T04:00:00Z'))).toBe(
      '2026-12-15',
    );
  });

  it('renews a start on the 31st on the last day of shorter months', () => {
    const endOfMonth = new Date('2027-01-31T04:00:00Z');
    expect(nextRenewal(endOfMonth, new Date('2027-02-01T04:00:00Z'))).toBe(
      '2027-02-28',
    );
    expect(nextRenewal(endOfMonth, new Date('2027-03-05T04:00:00Z'))).toBe(
      '2027-03-31',
    );
    expect(nextRenewal(endOfMonth, new Date('2027-04-02T04:00:00Z'))).toBe(
      '2027-04-30',
    );
  });

  it('uses the Sri Lanka day of the start, not the UTC one', () => {
    // 21:00 UTC on 31 Dec is already 1 Jan in Sri Lanka.
    expect(
      nextRenewal(
        new Date('2026-12-31T21:00:00Z'),
        new Date('2027-01-10T04:00:00Z'),
      ),
    ).toBe('2027-02-01');
  });
});
