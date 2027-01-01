import { HttpStatus, Injectable } from '@nestjs/common';
import { AppException } from '../../common/errors/app-exception.js';
import type { Db } from '../../common/prisma/db.js';
import { AdminNotificationsRepository } from './admin-notifications.repository.js';
import {
  type AdminNotificationCategory,
  type AdminNotificationKind,
  categoryOf,
  companyPath,
  CONTACT_MESSAGES_PATH,
  FEED_LIMIT,
  FEED_WINDOW_MS,
  fitMessage,
  fitTitle,
  KINDS,
  READ_ALL_LIMIT,
  SEVERITY_NAMES,
  websiteRequestPath,
} from './admin-notifications.rules.js';

export type AdminNotificationView = {
  id: string;
  type: AdminNotificationCategory;
  severity: (typeof SEVERITY_NAMES)[keyof typeof SEVERITY_NAMES];
  dashboard: 'admin';
  title: string;
  message: string;
  createdAt: string;
  read: boolean;
  // Both or neither: a link into the admin console.
  actionLabel?: string;
  href?: string;
};

export type AdminNotificationFeed = { items: AdminNotificationView[]; unreadCount: number };

type Notice = { title: string; message: string; action: { label: string; href: string } };

const notFound = () => new AppException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'That notification does not exist.');

const windowStart = (now: Date) => new Date(now.getTime() - FEED_WINDOW_MS);

// System notifications for the platform team (the admin console bell). Never
// email or WhatsApp. The module where something happens raises one here, in
// the transaction of that change, so a notification exists exactly when the
// change does. Every admin sees every notification of the last 30 days, with
// their own read state.
@Injectable()
export class AdminNotificationsService {
  constructor(private readonly repository: AdminNotificationsRepository) {}

  // --- Raised by other modules (pass the open transaction) -------------------

  // The Owner accepted the invite: the company is active.
  companyOnboarded(company: { id: string; name: string }, db?: Db) {
    return this.raise(
      'company.setup_completed',
      { title: 'Company onboarded', message: `The Owner of ${company.name} accepted the invite.`, action: { label: 'View company', href: companyPath(company.id) } },
      db,
    );
  }

  // The trial or the paid time ran out; `reason` says which.
  companyLockedForNonPayment(company: { id: string; name: string }, reason: string, db?: Db) {
    return this.raise(
      'company.suspended_non_payment',
      { title: 'Locked for non-payment', message: `${company.name}: ${reason}`, action: { label: 'View company', href: companyPath(company.id) } },
      db,
    );
  }

  // A company asked the platform team to build its website.
  websiteRequested(request: { id: string; reference: string; companyName: string }, db?: Db) {
    return this.raise(
      'website.requested',
      { title: 'Website build requested', message: `${request.companyName} · ${request.reference}`, action: { label: 'View request', href: websiteRequestPath(request.id) } },
      db,
    );
  }

  // A visitor sent the contact form. `subject` is its label, e.g. "Sales".
  contactMessageReceived(message: { name: string; subject: string }, db?: Db) {
    return this.raise(
      'contact.received',
      { title: 'New contact message', message: `${message.name} · ${message.subject}`, action: { label: 'View messages', href: CONTACT_MESSAGES_PATH } },
      db,
    );
  }

  // --- The signed-in admin's bell -------------------------------------------

  // Newest first, with this admin's read state and unread total.
  async feed(adminId: string, now = new Date()): Promise<AdminNotificationFeed> {
    const since = windowStart(now);
    const [rows, unreadCount] = await Promise.all([this.repository.feed(adminId, since, FEED_LIMIT), this.repository.unreadCount(adminId, since)]);
    return {
      items: rows.map((row) => ({
        id: row.id,
        type: categoryOf(row.kind),
        severity: SEVERITY_NAMES[row.severity],
        dashboard: 'admin' as const,
        title: row.title,
        message: row.message,
        createdAt: row.createdAt.toISOString(),
        read: row.receipts.length > 0,
        ...(row.actionLabel && row.actionHref ? { actionLabel: row.actionLabel, href: row.actionHref } : {}),
      })),
      unreadCount,
    };
  }

  async markRead(adminId: string, id: string, now = new Date()): Promise<void> {
    if (!(await this.repository.exists(id, windowStart(now)))) throw notFound();
    await this.repository.markRead(adminId, [id], now);
  }

  async markAllRead(adminId: string, now = new Date()): Promise<void> {
    const unread = await this.repository.unreadIds(adminId, windowStart(now), READ_ALL_LIMIT);
    await this.repository.markRead(adminId, unread.map((row) => row.id), now);
  }

  private async raise(kind: AdminNotificationKind, notice: Notice, db?: Db): Promise<void> {
    await this.repository.create(
      { kind, severity: KINDS[kind].severity, title: fitTitle(notice.title), message: fitMessage(notice.message), actionLabel: notice.action.label, actionHref: notice.action.href },
      db,
    );
  }
}
