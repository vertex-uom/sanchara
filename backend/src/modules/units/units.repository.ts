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

  // Deletes the room together with its date blocks. False when it doesn't exist.
  // Locking it first keeps new blocks out until this finishes. Anything else on
  // the room (bookings, later) makes the database refuse, and nothing is deleted.
  delete(propertyId: string, id: string): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<unknown[]>`
        SELECT id FROM rooms WHERE id = ${id}::uuid AND property_id = ${propertyId}::uuid FOR UPDATE`;
      if (locked.length === 0) return false;
      await tx.unavailableRoom.deleteMany({ where: { roomId: id, type: 'block' } });
      await tx.room.delete({ where: { id } });
      return true;
    });
  }
}
