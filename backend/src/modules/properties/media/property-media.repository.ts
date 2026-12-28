import { Injectable } from '@nestjs/common';
import type { Db } from '../../../common/prisma/db.js';
import { PrismaService } from '../../../common/prisma/prisma.service.js';

// Everything but the file bytes, for listing.
const WITHOUT_DATA = {
  id: true,
  kind: true,
  caption: true,
  position: true,
  isCover: true,
  contentType: true,
} as const;

// Prisma access for property media. Only PropertyMediaService uses it.
@Injectable()
export class PropertyMediaRepository {
  constructor(private readonly prisma: PrismaService) {}

  // The logo and photos in gallery order, without their bytes.
  listForProperty(companyId: string, propertyId: string, db: Db = this.prisma) {
    return db.propertyMedia.findMany({
      where: { companyId, propertyId },
      select: WITHOUT_DATA,
      orderBy: [{ position: 'asc' }, { id: 'asc' }],
    });
  }

  // Each property's cover photo, else its logo, for the property switcher.
  thumbnailsFor(companyId: string, db: Db = this.prisma) {
    return db.propertyMedia.findMany({
      where: { companyId, OR: [{ isCover: true }, { kind: 'LOGO' }] },
      select: { id: true, propertyId: true, kind: true },
    });
  }

  // The file, for the public image route.
  findFile(id: string, db: Db = this.prisma) {
    return db.propertyMedia.findUnique({
      where: { id },
      select: { data: true, contentType: true },
    });
  }

  async create(
    data: {
      companyId: string;
      propertyId: string;
      kind: 'LOGO' | 'IMAGE';
      contentType: string;
      bytes: Buffer;
      position?: number;
      isCover?: boolean;
    },
    db: Db,
  ) {
    const { bytes, ...rest } = data;
    return db.propertyMedia.create({
      data: { ...rest, sizeBytes: bytes.length, data: new Uint8Array(bytes) },
      select: WITHOUT_DATA,
    });
  }

  async deleteLogo(propertyId: string, db: Db) {
    await db.propertyMedia.deleteMany({ where: { propertyId, kind: 'LOGO' } });
  }

  async deleteImage(propertyId: string, id: string, db: Db) {
    const { count } = await db.propertyMedia.deleteMany({
      where: { id, propertyId, kind: 'IMAGE' },
    });
    return count === 1;
  }

  async setCover(propertyId: string, id: string | null, db: Db) {
    await db.propertyMedia.updateMany({
      where: { propertyId, isCover: true },
      data: { isCover: false },
    });
    if (id)
      await db.propertyMedia.update({ where: { id }, data: { isCover: true } });
  }

  async setCaption(propertyId: string, id: string, caption: string, db: Db) {
    await db.propertyMedia.updateMany({
      where: { id, propertyId, kind: 'IMAGE' },
      data: { caption },
    });
  }

  // Serialises media changes for one property until the transaction ends.
  async lockProperty(propertyId: string, db: Db) {
    await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'media:' + propertyId}))`;
  }
}
