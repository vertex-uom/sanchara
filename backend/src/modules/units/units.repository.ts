import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';

type UnitData = { name: string; roomTypeId: string; maxGuests: number; isActive: boolean };

// "Unit" in the API is a row in the `rooms` table. Every query is limited to one property.
@Injectable()
export class UnitsRepository {
  constructor(private readonly prisma: PrismaService) {}

  list(propertyId: string) {
    return this.prisma.room.findMany({ where: { propertyId }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] });
  }

  find(propertyId: string, id: string) {
    return this.prisma.room.findFirst({ where: { id, propertyId } });
  }

  create(propertyId: string, data: UnitData) {
    return this.prisma.room.create({ data: { ...data, propertyId } });
  }

  update(propertyId: string, id: string, data: UnitData) {
    return this.prisma.room.update({ where: { id, propertyId }, data });
  }
}
