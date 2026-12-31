import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { configureApp } from './../src/app.setup.js';
import { addDays, todayInColombo } from './../src/common/dates.js';
import { CompanyContext } from './../src/common/tenant-context/company-context.js';
import { PrismaService } from './../src/prisma/prisma.service.js';

// Uses its own companies and removes them afterwards; other data is never touched.
describe('Date blocks and availability (e2e)', () => {
  const companyId = randomUUID();
  const otherCompanyId = randomUUID();
  const slug = `test-${randomUUID()}`;
  const otherSlug = `test-${randomUUID()}`;
  const day = (n: number) => addDays(todayInColombo(), n);
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let typeId: string;
  // Two active rooms (2 guests), one inactive, and another company's room.
  let a: string, b: string, inactive: string, foreign: string, foreignBlock: string;

  const url = (path: string, property = slug) => `/v1/properties/${property}/${path}`;
  const http = () => request(app.getHttpServer());
  const input = (unitIds: string[], from: number, to: number, more: object = {}) => ({
    unitIds,
    startDate: day(from),
    endDate: day(to),
    reason: 'maintenance',
    ...more,
  });
  const block = (...args: Parameters<typeof input>) => http().post(url('blocks')).send(input(...args));
  const search = (from: number, to: number, more: object = {}) =>
    http().get(url('availability')).query({ arrival: day(from), departure: day(to), guests: 2, roomTypeId: 'all', ...more });
  const statusOf = async (unitId: string, from: number, to: number) =>
    (await search(from, to).expect(200)).body.units.find((u: { unit: { id: string } }) => u.unit.id === unitId)?.status;

  async function addProperty(id: string, propertySlug: string, names: string[]) {
    const company = await prisma.company.create({
      data: { id, name: 'Test', properties: { create: { slug: propertySlug, name: 'Test' } } },
      include: { properties: true },
    });
    const propertyId = company.properties[0].id;
    const roomType = await prisma.roomType.create({ data: { propertyId, name: 'Standard' } });
    const rooms = await prisma.room.createManyAndReturn({
      data: names.map((name) => ({ propertyId, roomTypeId: roomType.id, name, maxGuests: 2, isActive: name !== 'Off' })),
    });
    return { roomTypeId: roomType.id, ids: names.map((name) => rooms.find((room) => room.name === name)!.id) };
  }

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(CompanyContext)
      .useValue({ companyId })
      .compile();
    app = module.createNestApplication();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    const own = await addProperty(companyId, slug, ['Room 10', 'Room 2', 'Off']);
    typeId = own.roomTypeId;
    [a, b, inactive] = own.ids;
    [foreign] = (await addProperty(otherCompanyId, otherSlug, ['Room 1'])).ids;
    const date = new Date(`${day(1)}T00:00:00Z`);
    foreignBlock = (await prisma.unavailableRoom.create({ data: { roomId: foreign, startDate: date, endDate: date, reason: 'other' } })).id;
  });

  const property = { companyId: { in: [companyId, otherCompanyId] } };

  afterEach(() => prisma.unavailableRoom.deleteMany({ where: { room: { property: { companyId } } } }));

  afterAll(async () => {
    await prisma.unavailableRoom.deleteMany({ where: { room: { property } } });
    await prisma.room.deleteMany({ where: { property } });
    await prisma.roomType.deleteMany({ where: { property } });
    await prisma.property.deleteMany({ where: property });
    await prisma.company.deleteMany({ where: { id: property.companyId } });
    await app.close();
  });

  it('blocks a room, opens it by id, and frees the room when deleted', async () => {
    expect(await statusOf(a, 0, 3)).toBe('available');
    const created = await block([a], 0, 2, { note: ' Painting ', createdByName: 'ignored' }).expect(201);
    const [saved] = created.body;
    expect(saved).toEqual({
      id: expect.any(String), unitId: a, unitName: 'Room 10', startDate: day(0), endDate: day(2),
      reason: 'maintenance', note: 'Painting', createdAt: expect.any(String),
    });
    expect(await prisma.unavailableRoom.findUnique({ where: { id: saved.id } })).toMatchObject({ roomId: a, type: 'block', notes: 'Painting' });
    expect((await http().get(url(`blocks/${saved.id}`)).expect(200)).body).toEqual(saved);
    expect(await statusOf(a, 0, 3)).toBe('blocked');

    await http().delete(url(`blocks/${saved.id}`)).expect(204);
    expect(await prisma.unavailableRoom.findUnique({ where: { id: saved.id } })).toBeNull();
    expect(await statusOf(a, 0, 3)).toBe('available');
    expect((await http().delete(url(`blocks/${saved.id}`)).expect(404)).body.code).toBe('block_not_found');
    expect((await http().get(url(`blocks/${saved.id}`)).expect(404)).body.code).toBe('block_not_found');
  });

  it('shows a room added in Rooms & Units, then follows its block', async () => {
    const room = { name: 'New room', roomTypeId: typeId, maxGuests: 2, isActive: true };
    const { id } = (await http().post(url('units')).send(room).expect(201)).body;
    expect(await statusOf(id, 0, 1)).toBe('available');
    const [{ id: blockId }] = (await block([id], 0, 0, { reason: 'closure' }).expect(201)).body;
    expect(await statusOf(id, 0, 1)).toBe('blocked');
    await http().delete(url(`blocks/${blockId}`)).expect(204);
    expect(await statusOf(id, 0, 1)).toBe('available');
    await http().put(url(`units/${id}`)).send({ ...room, isActive: false }).expect(200);
    expect(await statusOf(id, 0, 1)).toBeUndefined();
  });

  it('counts the end date as blocked and the departure day as free', async () => {
    await block([a], 5, 7).expect(201);
    expect(await statusOf(a, 3, 5)).toBe('available');
    expect(await statusOf(a, 3, 6)).toBe('blocked');
    expect(await statusOf(a, 7, 8)).toBe('blocked');
    expect(await statusOf(a, 8, 9)).toBe('available');
  });

  it('creates one block per room in the order asked, or none at all', async () => {
    const both = await block([b, a, b], 1, 1).expect(201);
    expect(both.body.map((item: { unitId: string }) => item.unitId)).toEqual([b, a]);
    await block([a], 10, 12).expect(201);
    const refused = await block([b, a], 12, 13).expect(409);
    expect(refused.body).toMatchObject({ code: 'block_conflict', message: expect.stringContaining('Room 10 is already unavailable') });
    expect((await http().get(url('blocks')).query({ unitId: b, from: day(12) }).expect(200)).body).toEqual([]);
  });

  it('lists conflicts without saving anything', async () => {
    const [existing] = (await block([a], 3, 5).expect(201)).body;
    const conflicts = await http().post(url('blocks/conflicts')).send(input([a, b], 5, 6)).expect(200);
    expect(conflicts.body).toEqual([
      { id: existing.id, kind: 'block', unitId: a, unitName: 'Room 10', status: 'blocked', from: day(3), to: day(5) },
    ]);
    expect((await http().post(url('blocks/conflicts')).send(input([a, b], 6, 7)).expect(200)).body).toEqual([]);
    expect((await http().get(url('blocks')).expect(200)).body).toHaveLength(1);
  });

  it('filters the list by unit and dates', async () => {
    await block([a], 10, 12).expect(201);
    await block([a], 1, 2).expect(201);
    await block([b], 11, 11).expect(201);
    const starts = async (query: object) =>
      (await http().get(url('blocks')).query(query).expect(200)).body.map((x: { startDate: string }) => x.startDate);
    expect(await starts({})).toEqual([day(1), day(10), day(11)]);
    expect(await starts({ unitId: a })).toEqual([day(1), day(10)]);
    expect(await starts({ unitId: a, from: day(12), to: day(20) })).toEqual([day(10)]);
    expect(await starts({ from: day(2), to: day(9) })).toEqual([day(1)]);
    const reversed = await http().get(url('blocks')).query({ from: day(2), to: day(1) }).expect(422);
    expect(reversed.body.fieldErrors).toEqual({ to: "The end date can't be before the start date." });
    expect((await http().get(url('blocks')).query({ from: 'soon' }).expect(422)).body.fieldErrors).toHaveProperty('from');
    expect((await http().get(url('blocks')).query({ unitId: 'nope' }).expect(404)).body.code).toBe('unit_not_found');
  });

  it('lets only one of many simultaneous overlapping requests win', async () => {
    const orders = [[a, b], [b, a], [a], [b, a], [a, b], [a]];
    const results = await Promise.all(orders.map((unitIds, i) => block(unitIds, 20, 22 + i)));
    const refused = results.filter((r) => r.status !== 201);
    expect(refused).toHaveLength(orders.length - 1);
    for (const { body } of refused) {
      expect(body).toMatchObject({ status: 409, code: expect.stringMatching(/^(unit_taken|block_conflict)$/) });
    }
    expect(await prisma.unavailableRoom.count({ where: { roomId: a } })).toBe(1);
  });

  it.each([
    [{ unitIds: [] }, { unitIds: 'Select at least one unit.' }],
    [{ unitIds: undefined }, { unitIds: 'Select at least one unit.' }],
    [{ unitIds: ['nope'] }, { unitIds: "One of these units doesn't exist. Select again." }],
    [{ startDate: '2027-02-30' }, { startDate: 'Choose a start date.' }],
    [{ endDate: day(-1) }, { endDate: "End date can't be before the start date." }],
    [{ reason: 'holiday' }, { reason: 'Choose a reason.' }],
    [{ note: 'x'.repeat(201) }, { note: 'Keep the note to 200 characters.' }],
  ])('refuses a block with %j', async (changes, fieldErrors) => {
    const response = await block([a], 0, 1, changes).expect(422);
    expect(response.body).toEqual({ status: 422, code: 'validation_failed', message: expect.any(String), fieldErrors });
  });

  it('searches active rooms in name order and checks the guest count', async () => {
    const result = (await search(0, 1, { guests: 3 }).expect(200)).body;
    expect(result.params).toEqual({ arrival: day(0), departure: day(1), guests: 3, roomTypeId: 'all' });
    expect(result.roomTypes).toEqual([{ id: typeId, name: 'Standard' }]);
    expect(result.units.map((u: { unit: { name: string }; status: string }) => [u.unit.name, u.status])).toEqual([
      ['Room 2', 'capacity_too_small'],
      ['Room 10', 'capacity_too_small'],
    ]);
    expect(await statusOf(inactive, 0, 1)).toBeUndefined();
    expect((await search(0, 1, { roomTypeId: typeId }).expect(200)).body.units).toHaveLength(2);
  });

  it.each([
    [{ arrival: day(-1) }, 'arrival'],
    [{ departure: day(0) }, 'departure'],
    [{ guests: 0 }, 'guests'],
    [{ guests: 'two' }, 'guests'],
    [{ roomTypeId: 'nope' }, 'roomTypeId'],
  ])('refuses a search with %j', async (changes, field) => {
    expect(Object.keys((await search(0, 1, changes).expect(422)).body.fieldErrors)).toEqual([field]);
  });

  it("hides another company's rooms and blocks", async () => {
    expect((await http().get(url('blocks', otherSlug)).expect(404)).body.code).toBe('property_not_found');
    expect((await http().get(url(`blocks/${foreignBlock}`)).expect(404)).body.code).toBe('block_not_found');
    expect((await http().delete(url(`blocks/${foreignBlock}`)).expect(404)).body.code).toBe('block_not_found');
    expect((await http().get(url('blocks')).query({ unitId: foreign }).expect(404)).body.code).toBe('unit_not_found');
    expect((await block([foreign], 5, 6).expect(422)).body.fieldErrors).toHaveProperty('unitIds');
    expect(await prisma.unavailableRoom.count({ where: { roomId: foreign } })).toBe(1);
  });
});
