import { Injectable } from '@nestjs/common';
import type { Db } from '../../common/prisma/db.js';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { PlanTerms } from './plan.rules.js';

const INVOICE = { recordedBy: { select: { fullName: true } } } as const satisfies Prisma.SubscriptionInvoiceInclude;

export type InvoiceRecord = Prisma.SubscriptionInvoiceGetPayload<{ include: typeof INVOICE }>;

export type NewInvoice = Omit<Prisma.SubscriptionInvoiceUncheckedCreateInput, 'id' | 'sequence' | 'paidAt'>;

// A current subscription whose access ended before `today`. One with neither
// date set has no end date and never matches.
const endedBefore = (today: Date) =>
  ({
    endedAt: null,
    AND: [
      { OR: [{ trialEndsOn: { not: null } }, { paidUntil: { not: null } }] },
      { OR: [{ trialEndsOn: null }, { trialEndsOn: { lt: today } }] },
      { OR: [{ paidUntil: null }, { paidUntil: { lt: today } }] },
    ],
  }) satisfies Prisma.SubscriptionWhereInput;

// Prisma access for plans, subscriptions and their invoices. Only SubscriptionsService uses it.
@Injectable()
export class SubscriptionsRepository {
  constructor(private readonly prisma: PrismaService) {}

  activePlans() {
    return this.prisma.plan.findMany({ where: { isActive: true }, orderBy: { sortOrder: 'asc' } });
  }

  findPlanByCode(code: string, db: Db = this.prisma) {
    return db.plan.findUnique({ where: { code } });
  }

  // Companies on each plan (current subscriptions), by plan id.
  async companiesByPlan(): Promise<Map<number, number>> {
    const rows = await this.prisma.subscription.groupBy({ by: ['planId'], where: { endedAt: null }, _count: { _all: true } });
    return new Map(rows.map((row) => [row.planId, row._count._all]));
  }

  // Sets the plan's terms only if they are still `before`; false when another
  // admin changed the plan meanwhile.
  async changePlanTerms(id: number, before: PlanTerms, after: PlanTerms, db: Db) {
    const { count } = await db.plan.updateMany({ where: { id, ...before }, data: after });
    return count === 1;
  }

  create(subscription: { companyId: string; planId: number; trialDays: number }, db: Db = this.prisma) {
    return db.subscription.create({ data: subscription, include: { plan: true } });
  }

  // The company's current subscription with its plan, or null.
  findCurrent(companyId: string, db: Db = this.prisma) {
    return db.subscription.findFirst({ where: { companyId, endedAt: null }, include: { plan: true } });
  }

  update(id: string, data: Prisma.SubscriptionUncheckedUpdateInput, db: Db = this.prisma) {
    return db.subscription.update({ where: { id }, data });
  }

  // Sets the paid time only if it is still `previous`; false when another
  // payment was recorded meanwhile.
  async extendPaidTime(id: string, previous: Date | null, paidUntil: Date, db: Db = this.prisma) {
    const { count } = await db.subscription.updateMany({ where: { id, paidUntil: previous }, data: { paidUntil, status: 'ACTIVE' } });
    return count === 1;
  }

  createInvoice(invoice: NewInvoice, db: Db = this.prisma): Promise<InvoiceRecord> {
    return db.subscriptionInvoice.create({ data: invoice, include: INVOICE });
  }

  // Newest first.
  invoices(companyId: string, take: number): Promise<InvoiceRecord[]> {
    return this.prisma.subscriptionInvoice.findMany({ where: { companyId }, orderBy: [{ paidAt: 'desc' }, { sequence: 'desc' }], take, include: INVOICE });
  }

  // Current subscriptions of active companies whose access ended before `today`.
  endedOfActiveCompanies(today: Date) {
    return this.prisma.subscription.findMany({
      where: { ...endedBefore(today), company: { status: 'ACTIVE' } },
      select: { companyId: true, paidUntil: true },
    });
  }

  // True when the company's access is still over; its subscription row is then
  // locked until the transaction ends, so a payment recorded at the same
  // moment either came first (false) or waits.
  async lockIfEnded(companyId: string, today: Date, db: Db) {
    const { count } = await db.subscription.updateMany({ where: { ...endedBefore(today), companyId }, data: { updatedAt: new Date() } });
    return count === 1;
  }
}
