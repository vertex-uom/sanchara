import { categoryOf, companyPath, fitMessage, fitTitle, KINDS, websiteRequestPath } from './admin-notifications.rules.js';

describe('admin notification rules', () => {
  it('maps each kind to the category the bell shows', () => {
    expect(Object.keys(KINDS).map((kind) => [kind, categoryOf(kind)])).toEqual([
      ['company.setup_completed', 'company'],
      ['company.suspended_non_payment', 'subscription'],
      ['website.requested', 'website'],
      ['contact.received', 'system'],
    ]);
  });

  it('shows a kind it does not know as a system notification', () => {
    expect(categoryOf('billing.refunded')).toBe('system');
    expect(categoryOf('toString')).toBe('system');
  });

  it('keeps every kind within the column', () => {
    for (const kind of Object.keys(KINDS)) expect(kind.length).toBeLessThanOrEqual(40);
  });

  it('cuts text that is too long for its column and leaves the rest alone', () => {
    expect(fitTitle('Company onboarded')).toBe('Company onboarded');
    expect(fitMessage('a'.repeat(400))).toHaveLength(400);
    const cut = fitMessage('a'.repeat(401));
    expect(cut).toHaveLength(400);
    expect(cut.endsWith('…')).toBe(true);
    expect(fitTitle('b'.repeat(200))).toHaveLength(80);
  });

  it('links into the admin console without the /admin prefix', () => {
    expect(companyPath('c1')).toBe('/accounts/c1');
    expect(websiteRequestPath('r1')).toBe('/accounts/website-requests/r1');
  });
});
