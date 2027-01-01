import type { AuditEntry } from '../../generated/prisma/client.js';
import type { AuditChange, AuditValue } from '../audit/audit-details.js';
import type {
  AuditAction,
  AuditCategory,
  AuditRoleName,
} from './dto/audit-query.dto.js';

// Turns stored audit entries into what the Back Office shows. New entries carry
// the shared details format (audit-details.ts); older ones are read as best we can.

export type AuditRecordView = {
  id: string;
  category: AuditCategory;
  action: AuditAction;
  occurredAt: string;
  actor: { id: string; name: string; role: AuditRoleName };
  title: string;
  record: string;
  summary: string;
  propertyId: string | null;
  unit: string | null;
  changes: AuditChange[];
};

export type ActivityKind = AuditCategory | 'settings' | 'other';
export type ActivityView = {
  id: string;
  kind: ActivityKind;
  title: string;
  detail: string;
  occurredAt: string;
  actor: { name: string; roleLabel: string };
};

export type Person = { name: string; role: AuditRoleName };

// The Audit Trail's categories, by the first part of the action ("season.created").
// Seasons, rate plans, rates and packages are all pricing, so they file under Rates.
const CATEGORY_BY_PREFIX: Record<string, AuditCategory> = {
  season: 'rate',
  rate_plan: 'rate',
  rates: 'rate',
  package: 'rate',
  reservation: 'reservation',
  payment: 'payment',
  refund: 'refund',
  block: 'block',
  staff: 'staff',
};

// How the last part of the action reads in a title, and what kind of change it is.
const VERBS: Record<string, { words: string; action: AuditAction }> = {
  created: { words: 'created', action: 'created' },
  invited: { words: 'invited', action: 'created' },
  updated: { words: 'updated', action: 'updated' },
  settings_updated: { words: 'updated', action: 'updated' },
  status_changed: { words: 'changed', action: 'updated' },
  role_changed: { words: 'role changed', action: 'updated' },
  invite_resent: { words: 'invite sent again', action: 'updated' },
  deactivated: { words: 'deactivated', action: 'updated' },
  reactivated: { words: 'reactivated', action: 'updated' },
  deleted: { words: 'deleted', action: 'deleted' },
};

const ROLE_LABELS: Record<AuditRoleName, string> = {
  owner: 'Owner',
  manager: 'Manager',
  'front-desk': 'Front Desk',
};
const ROLES: readonly string[] = ['owner', 'manager', 'front-desk'];

type Details = {
  actorRole?: unknown;
  propertyId?: unknown;
  record?: unknown;
  changes?: unknown;
  name?: unknown;
  from?: unknown;
  to?: unknown;
  section?: unknown;
  fields?: unknown;
};

const asDetails = (value: unknown): Details =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Details)
    : {};
const str = (value: unknown) => (typeof value === 'string' ? value : null);

const split = (action: string) => {
  const dot = action.indexOf('.');
  return { prefix: action.slice(0, dot), verb: action.slice(dot + 1) };
};

// Which property the entry belongs to; null for company-wide ones (staff accounts).
export function propertyOf(entry: AuditEntry): string | null {
  const details = asDetails(entry.details);
  if (typeof details.propertyId === 'string') return details.propertyId;
  if ('propertyId' in details && details.propertyId === null) return null;
  return entry.entityType === 'property' ? entry.entityId : null;
}

function recordOf(entry: AuditEntry, details: Details) {
  const record = str(details.record);
  if (record) return record;
  // Older entries.
  if (entry.action.startsWith('staff.') && str(details.name))
    return `Staff account "${str(details.name)}"`;
  if (entry.action === 'property.settings_updated') return 'Property settings';
  if (entry.action === 'property.status_changed') return 'Property status';
  return entry.entityType.replace(/_/g, ' ');
}

function changesOf(details: Details): AuditChange[] {
  if (Array.isArray(details.changes)) return details.changes as AuditChange[];
  // Older entries kept only "from"/"to" (role or status) or the changed field names.
  const from = str(details.from);
  const to = str(details.to);
  if (from || to)
    return [
      {
        field: 'Change',
        before: from ? { kind: 'text', text: from } : null,
        after: to ? { kind: 'text', text: to } : null,
      },
    ];
  if (Array.isArray(details.fields))
    return (details.fields as unknown[])
      .filter((field) => typeof field === 'string')
      .map((field) => ({ field: field as string, before: null, after: null }));
  return [];
}

function roleOf(details: Details, person: Person | undefined): AuditRoleName {
  const role = str(details.actorRole);
  if (role && ROLES.includes(role)) return role as AuditRoleName;
  return person?.role ?? 'front-desk';
}

// "LKR 28,000", "USD 120.50", "21 Oct 2026".
export function formatValue(value: AuditValue): string {
  if (value.kind === 'text') return value.text;
  if (value.kind === 'date') {
    const [year, month, day] = value.date.split('-').map(Number);
    return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString(
      'en-GB',
      { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' },
    );
  }
  const { amountMinor, currency } = value.money;
  const whole = amountMinor % 100 === 0;
  return `${currency} ${(amountMinor / 100).toLocaleString('en-US', { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 })}`;
}

// The first few changes on one line: "Check-out 21 Oct 2026 → 23 Oct 2026 · Unit Room 3".
export function summarise(changes: AuditChange[]): string {
  return changes
    .slice(0, 3)
    .map(({ field, before, after }) => {
      if (before && after)
        return `${field} ${formatValue(before)} → ${formatValue(after)}`;
      const value = after ?? before;
      return value ? `${field} ${formatValue(value)}` : field;
    })
    .join(' · ');
}

// Null for entries outside the Audit Trail's categories (e.g. property settings).
export function toRecordView(
  entry: AuditEntry,
  people: Map<string, Person>,
): AuditRecordView | null {
  const { prefix, verb } = split(entry.action);
  const category = CATEGORY_BY_PREFIX[prefix];
  if (!category || !entry.actorId) return null;
  const details = asDetails(entry.details);
  const person = people.get(entry.actorId);
  const record = recordOf(entry, details);
  const changes = changesOf(details);
  const meaning = VERBS[verb] ?? {
    words: verb.replace(/_/g, ' '),
    action: 'updated' as const,
  };
  return {
    id: entry.id,
    category,
    action: meaning.action,
    occurredAt: entry.occurredAt.toISOString(),
    actor: {
      id: entry.actorId,
      name: person?.name ?? 'Former staff member',
      role: roleOf(details, person),
    },
    title: `${record} ${meaning.words}`,
    record,
    summary: summarise(changes),
    propertyId: propertyOf(entry),
    // Reservations will set this once they record their unit.
    unit: null,
    changes,
  };
}

// Overview's recent activity: the trail's categories plus property settings.
export function toActivityView(
  entry: AuditEntry,
  people: Map<string, Person>,
): ActivityView | null {
  const { prefix, verb } = split(entry.action);
  const kind: ActivityKind | undefined =
    CATEGORY_BY_PREFIX[prefix] ??
    (prefix === 'property' ? 'settings' : undefined);
  if (!kind || !entry.actorId) return null;
  const details = asDetails(entry.details);
  const person = people.get(entry.actorId);
  const record = recordOf(entry, details);
  const meaning = VERBS[verb] ?? {
    words: verb.replace(/_/g, ' '),
    action: 'updated' as const,
  };
  return {
    id: entry.id,
    kind,
    title: `${record} ${meaning.words}`,
    detail: summarise(changesOf(details)),
    occurredAt: entry.occurredAt.toISOString(),
    actor: {
      name: person?.name ?? 'Former staff member',
      roleLabel: ROLE_LABELS[roleOf(details, person)],
    },
  };
}
