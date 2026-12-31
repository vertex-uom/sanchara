import { Injectable } from '@nestjs/common';
import { toDbDate } from '../../common/dates.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';

// Both days are included; a missing one means no limit on that side.
export type DayRange = { from?: string; to?: string };

export type NewBlock = Pick<Prisma.UnavailableRoomUncheckedCreateInput, 'startDate' | 'endDate' | 'reason' | 'notes'>;

const WITH_ROOM_NAME = { room: { select: { name: true } } } as const;

export type BlockRow = Prisma.UnavailableRoomGetPayload<{ include: typeof WITH_ROOM_NAME }>;

// The `unavailable_rooms` table. Every query is limited to one property.
@Injectable()
export class BlocksRepository {
  constructor(private readonly prisma: PrismaService) {}

  // Rows that share at least one day with the range, earliest first.
  findOverlapping(propertyId: string, { from, to }: DayRange, roomIds?: string[]): Promise<BlockRow[]> {
    return this.prisma.unavailableRoom.findMany({
      where: {
        room: { propertyId },
        roomId: roomIds && { in: roomIds },
        startDate: to ? { lte: toDbDate(to) } : undefined,
        endDate: from ? { gte: toDbDate(from) } : undefined,
      },
      include: WITH_ROOM_NAME,
      orderBy: [{ startDate: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
    });
  }

  findBlock(propertyId: string, id: string): Promise<BlockRow | null> {
    return this.prisma.unavailableRoom.findFirst({
      where: { id, type: 'block', room: { propertyId } },
      include: WITH_ROOM_NAME,
    });
  }

  // One row per room, all or nothing. Locking the rooms first (always in the same
  // order) makes simultaneous requests take turns; the database's overlap rule
  // then refuses the later one.
  createBlocks(roomIds: string[], block: NewBlock): Promise<BlockRow[]> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM rooms WHERE id = ANY(${roomIds}::uuid[]) ORDER BY id FOR UPDATE`;
      return tx.unavailableRoom.createManyAndReturn({
        data: roomIds.map((roomId) => ({ ...block, roomId })),
        include: WITH_ROOM_NAME,
      });
    });
  }

  // False when there was nothing to delete.
  async deleteBlock(propertyId: string, id: string): Promise<boolean> {
    const { count } = await this.prisma.unavailableRoom.deleteMany({ where: { id, type: 'block', room: { propertyId } } });
    return count > 0;
  }
}
