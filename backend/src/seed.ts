import './load-env.js';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, type BlockReason } from './generated/prisma/client.js';

// Dummy data for local development. Run with:
//   docker compose exec api npx prisma db seed
// Safe to run again: every row has a fixed id, so nothing is added twice.
// Existing companies, room types and rooms are left as they are. Only two things
// change: each property goes back to its owner below, and the three sample blocks
// are moved so that one always covers today.

const DAY_MS = 24 * 60 * 60 * 1000;
const LOCAL_HOSTS = ['postgres', 'localhost', '127.0.0.1'];

const PALM_BREEZE_COMPANY = '10000000-0000-4000-8000-000000000001';
const LAGOON_VIEW_COMPANY = '10000000-0000-4000-8000-000000000002';
const PALM_BREEZE = '20000000-0000-4000-8000-000000000001';
const LAGOON_VIEW = '20000000-0000-4000-8000-000000000002';
const DELUXE = '30000000-0000-4000-8000-000000000001';
const STANDARD = '30000000-0000-4000-8000-000000000002';
const FAMILY = '30000000-0000-4000-8000-000000000003';
const roomId = (n: number) => `40000000-0000-4000-8000-00000000000${n}`;
const blockId = (n: number) => `50000000-0000-4000-8000-00000000000${n}`;

// The companies that own the properties. For now Palm Breeze Hotels owns both;
// Lagoon View Hotels is kept for when the properties have separate owners again.
const COMPANIES = [
  { id: PALM_BREEZE_COMPANY, name: 'Palm Breeze Hotels' },
  { id: LAGOON_VIEW_COMPANY, name: 'Lagoon View Hotels' },
];

const PROPERTIES = [
  { id: PALM_BREEZE, companyId: PALM_BREEZE_COMPANY, slug: 'palm-breeze', name: 'Palm Breeze Guest House' },
  { id: LAGOON_VIEW, companyId: PALM_BREEZE_COMPANY, slug: 'lagoon-view', name: 'Lagoon View Villa' },
];

const ROOM_TYPES = [
  { id: DELUXE, name: 'Deluxe', description: 'Spacious rooms with a comfortable setup' },
  { id: STANDARD, name: 'Standard', description: 'Comfortable and budget-friendly rooms' },
  { id: FAMILY, name: 'Family', description: 'Larger rooms for families' },
];

// Rooms 1 to 3 are Deluxe and 4 to 8 Standard; Room 8 is inactive.
const ROOMS = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => {
  const deluxe = n <= 3;
  return {
    id: roomId(n),
    name: `Room ${n}`,
    roomTypeId: deluxe ? DELUXE : STANDARD,
    maxGuests: deluxe ? 3 : 2,
    isActive: n !== 8,
    photoUrl: `/images/rooms/${deluxe ? 'deluxe' : 'standard'}-room.jpg`,
  };
});

// Days are counted from today, e.g. -2 is two days ago. End days are included.
const BLOCKS: { id: string; room: number; from: number; to: number; reason: BlockReason; notes: string }[] = [
  { id: blockId(1), room: 4, from: -2, to: 4, reason: 'maintenance', notes: 'Bathroom retiling' },
  { id: blockId(2), room: 6, from: 7, to: 9, reason: 'closure', notes: 'Closed for deep cleaning' },
  { id: blockId(3), room: 2, from: 14, to: 15, reason: 'other', notes: 'Kept free for a photo shoot' },
];

// Today's date in Sri Lanka, plus some days, as the UTC midnight Prisma uses for dates.
function dayFromToday(days: number): Date {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Colombo' }).format(new Date());
  return new Date(Date.parse(`${today}T00:00:00Z`) + days * DAY_MS);
}

async function seed(prisma: PrismaClient) {
  const skipped = await prisma.$transaction(async (tx) => {
    for (const company of COMPANIES) await tx.company.upsert({ where: { id: company.id }, create: company, update: {} });
    for (const property of PROPERTIES) {
      await tx.property.upsert({ where: { id: property.id }, create: property, update: { companyId: property.companyId } });
    }
    // Creation times one second apart keep the display order.
    const start = Date.now();
    for (const [index, roomType] of ROOM_TYPES.entries()) {
      const create = { ...roomType, propertyId: PALM_BREEZE, createdAt: new Date(start + index * 1000) };
      await tx.roomType.upsert({ where: { id: roomType.id }, create, update: {} });
    }
    for (const room of ROOMS) {
      await tx.room.upsert({ where: { id: room.id }, create: { ...room, propertyId: PALM_BREEZE }, update: {} });
    }

    const notMoved: string[] = [];
    for (const block of BLOCKS) {
      const dates = { startDate: dayFromToday(block.from), endDate: dayFromToday(block.to) };
      // Never fight with a block someone added on the same dates.
      const clash = await tx.unavailableRoom.findFirst({
        where: {
          roomId: roomId(block.room),
          id: { not: block.id },
          startDate: { lte: dates.endDate },
          endDate: { gte: dates.startDate },
        },
      });
      if (clash) {
        notMoved.push(`Room ${block.room}`);
        continue;
      }
      await tx.unavailableRoom.upsert({
        where: { id: block.id },
        create: { id: block.id, roomId: roomId(block.room), reason: block.reason, notes: block.notes, ...dates },
        update: dates,
      });
    }
    return notMoved;
  });

  if (skipped.length > 0) console.log(`Skipped sample blocks that overlap yours: ${skipped.join(', ')}`);
  const [companies, properties, roomTypes, rooms, blocks] = await Promise.all([
    prisma.company.count(),
    prisma.property.count(),
    prisma.roomType.count(),
    prisma.room.count(),
    prisma.unavailableRoom.count(),
  ]);
  console.log(`Database now has: ${JSON.stringify({ companies, properties, roomTypes, rooms, blocks })}`);
}

const databaseUrl = process.env['DATABASE_URL'];
const host = databaseUrl ? new URL(databaseUrl).hostname : '(DATABASE_URL is not set)';
// The repo .env can point at an online database; dummy data belongs only in the local one.
if (!LOCAL_HOSTS.includes(host)) throw new Error(`Dummy data is only for the local database, not ${host}`);

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });
try {
  await seed(prisma);
} finally {
  await prisma.$disconnect();
}
