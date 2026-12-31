import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';

type RoomTypeData = { name: string; description: string | null };

// Every query is limited to one property.
@Injectable()
export class RoomTypesRepository {
  constructor(private readonly prisma: PrismaService) {}

  list(propertyId: string) {
    return this.prisma.roomType.findMany({ where: { propertyId }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] });
  }

  find(propertyId: string, id: string) {
    return this.prisma.roomType.findFirst({ where: { id, propertyId } });
  }

  create(propertyId: string, data: RoomTypeData) {
    return this.prisma.roomType.create({ data: { ...data, propertyId } });
  }

  update(propertyId: string, id: string, data: RoomTypeData) {
    return this.prisma.roomType.update({ where: { id, propertyId }, data });
  }

  // False when it doesn't exist. The database refuses while units still use it.
  async delete(propertyId: string, id: string): Promise<boolean> {
    const { count } = await this.prisma.roomType.deleteMany({ where: { id, propertyId } });
    return count > 0;
  }
}
