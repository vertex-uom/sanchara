import {
  auditChanges,
  auditDate,
  auditMoney,
  auditText,
  type AuditField,
} from './audit-details.js';

type Row = { name: string; startsOn: Date; price: number | null };

const FIELDS: AuditField<Row>[] = [
  { label: 'Name', read: (row) => auditText(row.name) },
  { label: 'From', read: (row) => auditDate(row.startsOn) },
  { label: 'Price', read: (row) => auditMoney(row.price, 'LKR') },
];

const before: Row = {
  name: 'Peak season',
  startsOn: new Date('2026-12-01'),
  price: 1_000_000,
};

describe('auditChanges', () => {
  it('lists only the fields that changed on an update', () => {
    const after = { ...before, startsOn: new Date('2026-12-05') };
    expect(auditChanges(FIELDS, before, after)).toEqual([
      {
        field: 'From',
        before: { kind: 'date', date: '2026-12-01' },
        after: { kind: 'date', date: '2026-12-05' },
      },
    ]);
  });

  it('lists every field on a create, with no before values', () => {
    const changes = auditChanges(FIELDS, null, before);
    expect(changes).toHaveLength(3);
    expect(changes.every((change) => change.before === null)).toBe(true);
  });

  it('lists every field on a delete, with no after values', () => {
    expect(
      auditChanges(FIELDS, before, null).every(
        (change) => change.after === null,
      ),
    ).toBe(true);
  });

  it('returns nothing when nothing changed', () => {
    expect(auditChanges(FIELDS, before, { ...before })).toEqual([]);
  });
});
