import type { NotificationSeverity } from '../../generated/prisma/client.js';

// Newest notifications returned to the bell.
export const FEED_LIMIT = 30;
// Most notifications marked read by one "mark all as read".
export const READ_ALL_LIMIT = 500;
// Older notifications leave the bell (and its unread count).
export const FEED_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

// Category the bell shows an icon for (the frontend's NotificationType).
export type AdminNotificationCategory = 'company' | 'subscription' | 'website' | 'system';

// What can ring the admin bell (admin_notifications.kind): events that happen
// without an admin doing them.
export const KINDS = {
  'company.setup_completed': { category: 'company', severity: 'SUCCESS' },
  'company.suspended_non_payment': { category: 'subscription', severity: 'WARNING' },
  'website.requested': { category: 'website', severity: 'INFO' },
  'contact.received': { category: 'system', severity: 'INFO' },
} as const satisfies Record<string, { category: AdminNotificationCategory; severity: NotificationSeverity }>;

export type AdminNotificationKind = keyof typeof KINDS;

// Unknown kinds (rows from a newer version) still show, as plain system ones.
export const categoryOf = (kind: string): AdminNotificationCategory => (Object.hasOwn(KINDS, kind) ? KINDS[kind as AdminNotificationKind].category : 'system');

export const SEVERITY_NAMES = {
  INFO: 'info',
  SUCCESS: 'success',
  WARNING: 'warning',
  CRITICAL: 'critical',
} as const satisfies Record<NotificationSeverity, string>;

// Paths in the admin console (frontend features/platform-admin).
export const companyPath = (companyId: string) => `/accounts/${companyId}`;
export const websiteRequestPath = (requestId: string) => `/accounts/website-requests/${requestId}`;
export const CONTACT_MESSAGES_PATH = '/contact-messages';

// Column sizes of admin_notifications.
const TITLE_MAX = 80;
const MESSAGE_MAX = 400;

// Names come from people; a long one is cut rather than refused.
const cut = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);
export const fitTitle = (text: string) => cut(text, TITLE_MAX);
export const fitMessage = (text: string) => cut(text, MESSAGE_MAX);
