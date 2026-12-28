import { Injectable } from '@nestjs/common';
import type { Db } from '../../common/prisma/db.js';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import type {
  PackageItemKind,
  PackagePayment,
  PackageStatus,
  PackageTheme,
  Prisma,
} from '../../generated/prisma/client.js';

// A package with its itinerary, days and items in order.
const WITH_DAYS = {
  days: {
    orderBy: { position: 'asc' },
    include: { items: { orderBy: { position: 'asc' } } },
  },
} as const satisfies Prisma.PackageInclude;

export type PackageWithDays = Prisma.PackageGetPayload<{
  include: typeof WITH_DAYS;
}>;

export type DayData = {
  id?: string;
  title: string;
  note: string;
  items: {
    id?: string;
    kind: PackageItemKind;
    name: string;
    description: string;
    payment: PackagePayment;
    priceMinor: number | null;
  }[];
};

// Prisma access for packages. Only PackagesService uses it. Every query is
// filtered by company and property.
@Injectable()
export class PackagesRepository {
  constructor(private readonly prisma: PrismaService) {}

  // Newest first. Search matches the name or tagline, ignoring case.
  list(
    companyId: string,
    propertyId: string,
    search: string | undefined,
    db: Db = this.prisma,
  ) {
    const where: Prisma.PackageWhereInput = {
      companyId,
      propertyId,
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' } },
              { tagline: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    return db.package.findMany({
      where,
      include: WITH_DAYS,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
  }

  find(
    companyId: string,
    propertyId: string,
    id: string,
    db: Db = this.prisma,
  ) {
    return db.package.findFirst({
      where: { id, companyId, propertyId },
      include: WITH_DAYS,
    });
  }

  create(
    companyId: string,
    propertyId: string,
    data: { name: string; theme: PackageTheme; nights: number },
    db: Db = this.prisma,
  ) {
    return db.package.create({
      data: {
        companyId,
        propertyId,
        ...data,
        days: { create: [{ position: 0, title: 'Day 1', note: 'Arrival' }] },
      },
      include: WITH_DAYS,
    });
  }

  // Moves the version on only if it still is `expected`; false when someone else saved first.
  async bumpVersion(
    id: string,
    expected: number,
    data: {
      name: string;
      tagline: string;
      status: PackageStatus;
      nights: number;
    },
    db: Db,
  ) {
    const { count } = await db.package.updateMany({
      where: { id, version: expected },
      data: { ...data, version: { increment: 1 } },
    });
    return count === 1;
  }

  // Replaces the itinerary. Ids given are kept (the service only passes the package's own).
  async replaceDays(packageId: string, days: DayData[], db: Db) {
    await db.packageDay.deleteMany({ where: { packageId } });
    for (const [position, day] of days.entries()) {
      await db.packageDay.create({
        data: {
          ...(day.id ? { id: day.id } : {}),
          packageId,
          position,
          title: day.title,
          note: day.note,
          items: {
            create: day.items.map((item, index) => ({
              ...(item.id ? { id: item.id } : {}),
              position: index,
              ...withoutId(item),
            })),
          },
        },
      });
    }
  }

  async delete(id: string, db: Db) {
    await db.package.delete({ where: { id } });
  }
}

function withoutId<T extends { id?: string }>({ id: _id, ...rest }: T) {
  return rest;
}
