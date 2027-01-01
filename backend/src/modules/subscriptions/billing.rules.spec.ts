import { accessEndsOn, addMonths, billingState, colomboDay, invoiceNumber, paidPeriod, parseDateKey, toDateKey, trialEnd } from './billing.rules.js';

const day = (key: string) => parseDateKey(key)!;
const keys = ({ start, end }: { start: Date; end: Date }) => [toDateKey(start), toDateKey(end)];

describe('billing rules', () => {
  it('reads the Sri Lanka calendar date of an instant', () => {
    // 18:29 UTC is 23:59 in Colombo; one minute later it is the next day there.
    expect(toDateKey(colomboDay(new Date('2027-01-14T18:29:00Z')))).toBe('2027-01-14');
    expect(toDateKey(colomboDay(new Date('2027-01-14T18:30:00Z')))).toBe('2027-01-15');
  });

  it('adds calendar months, clamping to the last day of a shorter month', () => {
    expect(toDateKey(addMonths(day('2027-01-31'), 1))).toBe('2027-02-28');
    expect(toDateKey(addMonths(day('2028-01-31'), 1))).toBe('2028-02-29');
    expect(toDateKey(addMonths(day('2027-11-15'), 3))).toBe('2028-02-15');
    expect(toDateKey(addMonths(day('2027-03-10'), 12))).toBe('2028-03-10');
  });

  it('accepts only real dates as date keys', () => {
    expect(parseDateKey('2027-02-30')).toBeNull();
    expect(parseDateKey('2027-2-3')).toBeNull();
    expect(parseDateKey('tomorrow')).toBeNull();
    expect(toDateKey(day('2027-02-28'))).toBe('2027-02-28');
  });

  it('a trial counts its first day; zero days is over before it starts', () => {
    expect(toDateKey(trialEnd(day('2027-01-01'), 14))).toBe('2027-01-14');
    expect(toDateKey(trialEnd(day('2027-01-01'), 1))).toBe('2027-01-01');
    expect(toDateKey(trialEnd(day('2027-01-01'), 0))).toBe('2026-12-31');
    expect(billingState({ trialEndsOn: trialEnd(day('2027-01-01'), 0), paidUntil: null }, day('2027-01-01'), false)).toBe('ended');
  });

  it('access ends on the later of the trial and the paid time', () => {
    expect(accessEndsOn({ trialEndsOn: null, paidUntil: null })).toBeNull();
    expect(toDateKey(accessEndsOn({ trialEndsOn: day('2027-01-14'), paidUntil: null })!)).toBe('2027-01-14');
    expect(toDateKey(accessEndsOn({ trialEndsOn: day('2027-01-14'), paidUntil: day('2027-02-14') })!)).toBe('2027-02-14');
    expect(toDateKey(accessEndsOn({ trialEndsOn: day('2027-03-01'), paidUntil: day('2027-02-14') })!)).toBe('2027-03-01');
  });

  it('a payment starts after the access already given', () => {
    const today = day('2027-01-10');
    // Nothing yet: starts today.
    expect(keys(paidPeriod({ trialEndsOn: null, paidUntil: null }, today, 1))).toEqual(['2027-01-10', '2027-02-09']);
    // In the trial: the rest of the trial is kept.
    expect(keys(paidPeriod({ trialEndsOn: day('2027-01-14'), paidUntil: null }, today, 1))).toEqual(['2027-01-15', '2027-02-14']);
    // Already paid ahead: the months are added on.
    expect(keys(paidPeriod({ trialEndsOn: day('2027-01-14'), paidUntil: day('2027-02-14') }, today, 2))).toEqual(['2027-02-15', '2027-04-14']);
    // Access ended a while ago: starts today, not back then.
    expect(keys(paidPeriod({ trialEndsOn: day('2026-12-20'), paidUntil: null }, today, 12))).toEqual(['2027-01-10', '2028-01-09']);
    // Access ends today: starts tomorrow.
    expect(keys(paidPeriod({ trialEndsOn: today, paidUntil: null }, today, 1))).toEqual(['2027-01-11', '2027-02-10']);
  });

  it('names the billing state', () => {
    const today = day('2027-01-10');
    expect(billingState({ trialEndsOn: null, paidUntil: null }, today, true)).toBe('not-started');
    expect(billingState({ trialEndsOn: null, paidUntil: day('2027-02-09') }, today, true)).toBe('paid');
    expect(billingState({ trialEndsOn: day('2027-01-14'), paidUntil: null }, today, false)).toBe('trial');
    expect(billingState({ trialEndsOn: today, paidUntil: null }, today, false)).toBe('trial');
    expect(billingState({ trialEndsOn: day('2027-01-09'), paidUntil: null }, today, false)).toBe('ended');
    expect(billingState({ trialEndsOn: day('2026-12-01'), paidUntil: day('2027-01-09') }, today, false)).toBe('ended');
    expect(billingState({ trialEndsOn: day('2026-12-01'), paidUntil: today }, today, false)).toBe('paid');
    expect(billingState({ trialEndsOn: null, paidUntil: null }, today, false)).toBe('no-end-date');
  });

  it('numbers invoices', () => {
    expect(invoiceNumber(42)).toBe('INV-000042');
    expect(invoiceNumber(1234567)).toBe('INV-1234567');
  });
});
