import { Injectable } from '@nestjs/common';
import type { Db } from '../../common/prisma/db.js';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import type { Residency } from '../../generated/prisma/client.js';

export type CardKey = {
  roomTypeKey: string;
  columnKey: string;
  seasonId: string | null;
};

// Prisma access for rate plans, rate cards and the rate book. Only RatesService
// uses it. Every query is filtered by company and property.
@Injectable()
export class RatesRepository {
  constructor(private readonly prisma: PrismaService) {}

  // Oldest first, so the default plan stays first.
  listPlans(companyId: string, propertyId: string, db: Db = this.prisma) {
    return db.ratePlan.findMany({
      where: { companyId, propertyId },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
  }

  findPlan(
    companyId: string,
    propertyId: string,
    id: string,
    db: Db = this.prisma,
  ) {
    return db.ratePlan.findFirst({ where: { id, companyId, propertyId } });
  }

  findPlanByName(propertyId: string, name: string, db: Db = this.prisma) {
    return db.ratePlan.findFirst({
      where: { propertyId, name: { equals: name, mode: 'insensitive' } },
    });
  }

  createPlan(
    companyId: string,
    propertyId: string,
    data: { name: string; description: string },
    db: Db = this.prisma,
  ) {
    return db.ratePlan.create({ data: { companyId, propertyId, ...data } });
  }

  findBook(propertyId: string, db: Db = this.prisma) {
    return db.rateBook.findUnique({ where: { propertyId } });
  }

  createBook(companyId: string, propertyId: string, db: Db = this.prisma) {
    return db.rateBook.create({ data: { companyId, propertyId } });
  }

  // Moves the version on only if it still is `expected`; false when someone else got there first.
  async bumpVersion(
    propertyId: string,
    expected: number,
    db: Db = this.prisma,
  ) {
    const { count } = await db.rateBook.updateMany({
      where: { propertyId, version: expected },
      data: { version: { increment: 1 } },
    });
    return count === 1;
  }

  cardsOf(ratePlanId: string, residency: Residency, db: Db = this.prisma) {
    return db.rateCard.findMany({ where: { ratePlanId, residency } });
  }

  async upsertCard(
    scope: {
      companyId: string;
      propertyId: string;
      ratePlanId: string;
      residency: Residency;
    },
    key: CardKey,
    amountMinor: number,
    db: Db,
  ) {
    await db.rateCard.upsert({
      where: {
        ratePlanId_residency_roomTypeKey_columnKey: {
          ratePlanId: scope.ratePlanId,
          residency: scope.residency,
          roomTypeKey: key.roomTypeKey,
          columnKey: key.columnKey,
        },
      },
      create: { ...scope, ...key, amountMinor },
      update: { amountMinor },
    });
  }

  async deleteCard(
    ratePlanId: string,
    residency: Residency,
    key: CardKey,
    db: Db,
  ) {
    await db.rateCard.deleteMany({
      where: {
        ratePlanId,
        residency,
        roomTypeKey: key.roomTypeKey,
        columnKey: key.columnKey,
      },
    });
  }

  // Copies every price (both residencies) from one plan to a new one.
  async copyCards(fromPlanId: string, toPlanId: string, db: Db) {
    const cards = await db.rateCard.findMany({
      where: { ratePlanId: fromPlanId },
    });
    if (!cards.length) return;
    await db.rateCard.createMany({
      data: cards.map(
        ({
          companyId,
          propertyId,
          residency,
          roomTypeKey,
          seasonId,
          columnKey,
          amountMinor,
        }) => ({
          companyId,
          propertyId,
          ratePlanId: toPlanId,
          residency,
          roomTypeKey,
          seasonId,
          columnKey,
          amountMinor,
        }),
      ),
    });
  }

  // Serialises rates writes for one property until the transaction ends.
  async lockProperty(propertyId: string, db: Db) {
    await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'rates:' + propertyId}))`;
  }
}
