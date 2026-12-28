import { Injectable } from '@nestjs/common';
import type { Db } from '../../common/prisma/db.js';
import { PrismaService } from '../../common/prisma/prisma.service.js';

export type SeasonData = { name: string; startsOn: Date; endsOn: Date };

// Prisma access for seasons. Only SeasonsService uses it. Every query is
// filtered by company and property, so one tenant never sees another's rows.
@Injectable()
export class SeasonsRepository {
  constructor(private readonly prisma: PrismaService) {}

  // Earliest first, as the Rates page lists them.
  listForProperty(companyId: string, propertyId: string, db: Db = this.prisma) {
    return db.season.findMany({
      where: { companyId, propertyId },
      orderBy: [{ startsOn: 'asc' }, { id: 'asc' }],
    });
  }

  // Null when the season doesn't exist or belongs to another property or company.
  find(
    companyId: string,
    propertyId: string,
    id: string,
    db: Db = this.prisma,
  ) {
    return db.season.findFirst({ where: { id, companyId, propertyId } });
  }

  // The first season of the property whose dates overlap [startsOn, endsOn] (both inclusive).
  findOverlapping(
    propertyId: string,
    startsOn: Date,
    endsOn: Date,
    exceptId: string | null,
    db: Db = this.prisma,
  ) {
    return db.season.findFirst({
      where: {
        propertyId,
        startsOn: { lte: endsOn },
        endsOn: { gte: startsOn },
        ...(exceptId ? { id: { not: exceptId } } : {}),
      },
      orderBy: { startsOn: 'asc' },
    });
  }

  // Names are compared without case: "Peak" and "peak" are the same season.
  findByName(
    propertyId: string,
    name: string,
    exceptId: string | null,
    db: Db = this.prisma,
  ) {
    return db.season.findFirst({
      where: {
        propertyId,
        name: { equals: name, mode: 'insensitive' },
        ...(exceptId ? { id: { not: exceptId } } : {}),
      },
    });
  }

  create(
    companyId: string,
    propertyId: string,
    data: SeasonData,
    db: Db = this.prisma,
  ) {
    return db.season.create({ data: { companyId, propertyId, ...data } });
  }

  update(id: string, data: SeasonData, db: Db = this.prisma) {
    return db.season.update({ where: { id }, data });
  }

  async delete(id: string, db: Db = this.prisma) {
    await db.season.delete({ where: { id } });
  }

  // Serialises season writes for one property until the transaction ends, so two
  // saves at the same moment can't both pass the overlap check. An advisory lock
  // touches no table, so this module never reaches into the properties table.
  async lockProperty(propertyId: string, db: Db) {
    await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'seasons:' + propertyId}))`;
  }
}
