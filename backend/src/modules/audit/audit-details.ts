import type { Prisma } from '../../generated/prisma/client.js';

// The shape every Back Office change writes into audit_entries.details, so the
// Audit Trail can show any entry the same way. Matches the frontend's
// AuditRecord (frontend/src/features/audit/types.ts).

// Kept local (not imported from staff) because audit depends on no module.
export type AuditRoleName = 'owner' | 'manager' | 'front-desk';

// A Before/After value. Money is in minor units; dates are "YYYY-MM-DD".
export type AuditValue =
  | { kind: 'text'; text: string }
  | { kind: 'money'; money: { amountMinor: number; currency: string } }
  | { kind: 'date'; date: string };

export type AuditChange = {
  field: string;
  before: AuditValue | null;
  after: AuditValue | null;
};

export type AuditDetails = {
  // The actor's role when the change was made, not today's role.
  actorRole: AuditRoleName;
  // Null for company-wide records, such as staff accounts.
  propertyId: string | null;
  // What the change was made to, e.g. 'Season "Peak season"'.
  record: string;
  changes: AuditChange[];
};

export const auditText = (
  value: string | null | undefined,
): AuditValue | null =>
  value === null || value === undefined ? null : { kind: 'text', text: value };

// Accepts "YYYY-MM-DD" or a Date (a Prisma @db.Date column comes back as a Date at UTC midnight).
export const auditDate = (
  value: string | Date | null | undefined,
): AuditValue | null => {
  if (value === null || value === undefined) return null;
  return {
    kind: 'date',
    date: typeof value === 'string' ? value : value.toISOString().slice(0, 10),
  };
};

export const auditMoney = (
  amountMinor: number | null | undefined,
  currency: string,
): AuditValue | null =>
  amountMinor === null || amountMinor === undefined
    ? null
    : { kind: 'money', money: { amountMinor, currency } };

// How one field of a record is labelled and read for the audit trail.
export type AuditField<T> = {
  label: string;
  read: (row: T) => AuditValue | null;
};

// Before/After rows for a change. Pass null as `before` for a create and as
// `after` for a delete: every field is listed. For an update only the fields
// that changed are listed.
export function auditChanges<T>(
  fields: AuditField<T>[],
  before: T | null,
  after: T | null,
): AuditChange[] {
  const rows = fields.map(({ label, read }) => ({
    field: label,
    before: before === null ? null : read(before),
    after: after === null ? null : read(after),
  }));
  if (before === null || after === null) return rows;
  return rows.filter(
    (row) => JSON.stringify(row.before) !== JSON.stringify(row.after),
  );
}

// AuditService.record() takes Prisma JSON; this converts without losing the type above.
export function auditDetails(details: AuditDetails): Prisma.InputJsonObject {
  return details as unknown as Prisma.InputJsonObject;
}
