import { isoDay, sriLankaDay, startOfSriLankaDay } from './sri-lanka-time.js';

describe('Sri Lanka time', () => {
  it('turns a moment into the Sri Lanka calendar day', () => {
    expect(sriLankaDay(new Date('2026-12-22T18:29:00Z'))).toBe('2026-12-22');
    expect(sriLankaDay(new Date('2026-12-22T18:30:00Z'))).toBe('2026-12-23');
  });

  it('knows when a Sri Lanka day starts', () => {
    expect(startOfSriLankaDay('2026-12-23').toISOString()).toBe(
      '2026-12-22T18:30:00.000Z',
    );
  });

  it('reads a date column as its calendar day', () => {
    expect(isoDay(new Date('2026-12-01T00:00:00Z'))).toBe('2026-12-01');
  });
});
