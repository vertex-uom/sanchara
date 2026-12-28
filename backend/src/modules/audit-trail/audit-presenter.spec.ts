import type { AuditEntry } from '../../generated/prisma/client.js';
import {
  formatValue,
  summarise,
  toRecordView,
  type Person,
} from './audit-presenter.js';

const entry = (overrides: Partial<AuditEntry>): AuditEntry =>
  ({
    id: 'entry-1',
    actorType: 'STAFF',
    actorId: 'staff-1',
    companyId: 'company-1',
    action: 'season.updated',
    entityType: 'season',
    entityId: 'season-1',
    details: {},
    occurredAt: new Date('2026-12-24T04:00:00Z'),
    ...overrides,
  }) as AuditEntry;

const people = new Map<string, Person>([
  ['staff-1', { name: 'Nisal Perera', role: 'owner' }],
]);

describe('audit presenter', () => {
  it('formats money, dates and text for people', () => {
    expect(
      formatValue({
        kind: 'money',
        money: { amountMinor: 2_800_000, currency: 'LKR' },
      }),
    ).toBe('LKR 28,000');
    expect(
      formatValue({
        kind: 'money',
        money: { amountMinor: 12_050, currency: 'USD' },
      }),
    ).toBe('USD 120.50');
    expect(formatValue({ kind: 'date', date: '2026-10-21' })).toBe(
      '21 Oct 2026',
    );
    expect(
      summarise([
        {
          field: 'From',
          before: { kind: 'date', date: '2026-12-01' },
          after: { kind: 'date', date: '2026-12-05' },
        },
      ]),
    ).toBe('From 1 Dec 2026 → 5 Dec 2026');
  });

  it('files seasons, rates and packages under Rates, with the role at the time', () => {
    const view = toRecordView(
      entry({
        details: {
          actorRole: 'manager',
          propertyId: 'property-1',
          record: 'Season "Peak season"',
          changes: [],
        },
      }),
      people,
    );
    expect(view).toMatchObject({
      category: 'rate',
      action: 'updated',
      title: 'Season "Peak season" updated',
      actor: { name: 'Nisal Perera', role: 'manager' },
    });
  });

  it('leaves out entries the Audit Trail has no category for', () => {
    expect(
      toRecordView(
        entry({ action: 'property.settings_updated', entityType: 'property' }),
        people,
      ),
    ).toBeNull();
  });
});
