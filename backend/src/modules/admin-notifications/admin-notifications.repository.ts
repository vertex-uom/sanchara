import { Injectable } from '@nestjs/common';
import type { Db } from '../../common/prisma/db.js';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import type { Prisma } from '../../generated/prisma/client.js';

export type NewAdminNotification = Omit<Prisma.AdminNotificationUncheckedCreateInput, 'id' | 'createdAt' | 'receipts'>;

const unreadBy = (adminId: string, since: Date): Prisma.AdminNotificationWhereInput => ({ createdAt: { gte: since }, receipts: { none: { adminId } } });

// Prisma access for admin notifications. Only AdminNotificationsService uses it.
@Injectable()
export class AdminNotificationsRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(notification: NewAdminNotification, db: Db = this.prisma) {
    return db.adminNotification.create({ data: notification, select: { id: true } });
  }

  // Newest first, each with this admin's receipt (if read).
  feed(adminId: string, since: Date, take: number) {
    return this.prisma.adminNotification.findMany({
      where: { createdAt: { gte: since } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take,
      include: { receipts: { where: { adminId }, select: { readAt: true } } },
    });
  }

  unreadCount(adminId: string, since: Date) {
    return this.prisma.adminNotification.count({ where: unreadBy(adminId, since) });
  }

  unreadIds(adminId: string, since: Date, take: number) {
    return this.prisma.adminNotification.findMany({ where: unreadBy(adminId, since), orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take, select: { id: true } });
  }

  async exists(id: string, since: Date) {
    return (await this.prisma.adminNotification.count({ where: { id, createdAt: { gte: since } } })) === 1;
  }

  // Already-read ones keep their first read time.
  async markRead(adminId: string, notificationIds: string[], at: Date) {
    if (notificationIds.length === 0) return;
    await this.prisma.adminNotificationReceipt.createMany({ data: notificationIds.map((notificationId) => ({ notificationId, adminId, readAt: at })), skipDuplicates: true });
  }
}
