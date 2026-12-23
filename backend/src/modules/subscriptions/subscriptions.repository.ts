import { Injectable } from '@nestjs/common';
import type { Db } from '../../common/prisma/db.js';
import { PrismaService } from '../../common/prisma/prisma.service.js';

// Prisma access for plans and subscriptions. Only SubscriptionsService uses it.
@Injectable()
export class SubscriptionsRepository {
  constructor(private readonly prisma: PrismaService) {}

  activePlans() {
    return this.prisma.plan.findMany({ where: { isActive: true }, orderBy: { sortOrder: 'asc' } });
  }

  findPlanByCode(code: string) {
    return this.prisma.plan.findUnique({ where: { code } });
  }

  // The current subscription, PENDING → ACTIVE. Count 0 when there is none to activate.
  activateCurrent(companyId: string, db: Db = this.prisma) {
    return db.subscription.updateMany({ where: { companyId, endedAt: null, status: 'PENDING' }, data: { status: 'ACTIVE' } });
  }

  // The company's current subscription with its plan and any scheduled plan.
  findCurrent(companyId: string, db: Db = this.prisma) {
    return db.subscription.findFirst({ where: { companyId, endedAt: null }, include: { plan: true, scheduledPlan: true } });
  }

  async update(id: string, data: { scheduledPlanId?: number | null; cancelledAt?: Date | null }, db: Db = this.prisma) {
    await db.subscription.update({ where: { id }, data });
  }

  // Newest first.
  invoicesFor(companyId: string, db: Db = this.prisma) {
    return db.invoice.findMany({ where: { companyId }, orderBy: [{ issuedOn: 'desc' }, { number: 'desc' }] });
  }

  findInvoice(companyId: string, id: string, db: Db = this.prisma) {
    return db.invoice.findFirst({ where: { id, companyId } });
  }

  create(subscription: { companyId: string; planId: number }, db: Db = this.prisma) {
    return db.subscription.create({ data: subscription, include: { plan: true } });
  }
}
