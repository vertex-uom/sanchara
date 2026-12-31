import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { configureApp } from './../src/app.setup.js';
import { CompanyContext } from './../src/common/tenant-context/company-context.js';
import { PrismaService } from './../src/prisma/prisma.service.js';

// Uses its own companies and removes them afterwards; other data is never touched.
describe('Rooms & Units (e2e)', () => {
  const companyId = randomUUID();
  const otherCompanyId = randomUUID();
  const slug = `test-${randomUUID()}`;
  const otherSlug = `test-${randomUUID()}`;
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let roomTypeId: string;
  let otherRoomTypeId: string;
  let otherRoomId: string;

  const url = (path: string, property = slug) => `/v1/properties/${property}/${path}`;
  const http = () => request(app.getHttpServer());
  const unit = (changes: object = {}) => ({ name: `Room ${randomUUID().slice(0, 8)}`, roomTypeId, maxGuests: 2, isActive: true, ...changes });

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(CompanyContext)
      .useValue({ companyId })
      .compile();
    app = module.createNestApplication();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    await prisma.company.create({ data: { id: companyId, name: 'Test', properties: { create: { slug, name: 'Test' } } } });
    const other = await prisma.company.create({
      data: { id: otherCompanyId, name: 'Other', properties: { create: { slug: otherSlug, name: 'Other' } } },
      include: { properties: true },
    });
    const otherPropertyId = other.properties[0].id;
    otherRoomTypeId = (await prisma.roomType.create({ data: { propertyId: otherPropertyId, name: 'Other' } })).id;
    otherRoomId = (
      await prisma.room.create({ data: { propertyId: otherPropertyId, roomTypeId: otherRoomTypeId, name: 'Other', maxGuests: 2 } })
    ).id;
    roomTypeId = (await http().post(url('room-types')).send({ name: ' Deluxe ', description: '' }).expect(201)).body.id;
  });

  afterAll(async () => {
    const property = { companyId: { in: [companyId, otherCompanyId] } };
    await prisma.unavailableRoom.deleteMany({ where: { room: { property } } });
    await prisma.room.deleteMany({ where: { property } });
    await prisma.roomType.deleteMany({ where: { property } });
    await prisma.property.deleteMany({ where: property });
    await prisma.company.deleteMany({ where: { id: property.companyId } });
    await app.close();
  });

  it('adds, lists and edits a room type', async () => {
    expect((await http().get(url('room-types')).expect(200)).body).toEqual([{ id: roomTypeId, name: 'Deluxe' }]);
    const edited = await http().put(url(`room-types/${roomTypeId}`)).send({ name: 'deluxe', description: 'Big' }).expect(200);
    expect(edited.body).toEqual({ id: roomTypeId, name: 'deluxe', description: 'Big' });
    const duplicate = await http().post(url('room-types')).send({ name: ' DELUXE ' }).expect(422);
    expect(duplicate.body.fieldErrors).toEqual({ name: 'This property already has a room type with this name.' });
  });

  it('adds a room, saves it in the database, edits it and switches it off and on', async () => {
    const created = (await http().post(url('units')).send(unit({ name: ' Room 1 ', id: 'ignored' })).expect(201)).body;
    expect(created).toEqual({ id: expect.any(String), name: 'Room 1', roomTypeId, maxGuests: 2, isActive: true, hasFutureReservations: false });
    expect(await prisma.room.findUnique({ where: { id: created.id } })).toMatchObject({ name: 'Room 1', roomTypeId });

    for (const isActive of [false, true]) {
      const saved = await http().put(url(`units/${created.id}`)).send(unit({ name: 'room 1', maxGuests: 4, isActive })).expect(200);
      expect(saved.body).toMatchObject({ name: 'room 1', maxGuests: 4, isActive });
    }
    expect((await http().get(url('units')).expect(200)).body).toContainEqual(expect.objectContaining({ id: created.id, name: 'room 1' }));
  });

  it('lets only one of two people add the same room name at once', async () => {
    const results = await Promise.all(['Twin', ' twin '].map((name) => http().post(url('units')).send(unit({ name }))));
    expect(results.map((r) => r.status).toSorted((a, b) => a - b)).toEqual([201, 422]);
    expect(results.find((r) => r.status === 422)?.body).toEqual({
      status: 422,
      code: 'validation_failed',
      message: 'Check the details and try again.',
      fieldErrors: { name: 'Another unit in this property already has this name.' },
    });
  });

  it.each([
    [{ name: '  ' }, { name: 'Enter a unit name.' }],
    [{ name: undefined }, { name: 'Enter a unit name.' }],
    [{ name: 'x'.repeat(51) }, { name: 'Keep the name to 50 characters.' }],
    [{ maxGuests: 0 }, { maxGuests: 'Enter a whole number from 1 to 20.' }],
    [{ maxGuests: 2.5 }, { maxGuests: 'Enter a whole number from 1 to 20.' }],
    [{ maxGuests: 21 }, { maxGuests: 'Enter a whole number from 1 to 20.' }],
    [{ roomTypeId: 'nonsense' }, { roomTypeId: 'Choose a room type.' }],
    [{ isActive: 'yes' }, { isActive: 'Choose active or inactive.' }],
  ])('refuses %j', async (changes, fieldErrors) => {
    const response = await http().post(url('units')).send(unit(changes)).expect(422);
    expect(response.body).toMatchObject({ code: 'validation_failed', fieldErrors });
  });

  it('deletes a unit together with its date blocks', async () => {
    const { id } = (await http().post(url('units')).send(unit()).expect(201)).body;
    const block = { unitIds: [id], startDate: '2030-01-01', endDate: '2030-01-02', reason: 'other' };
    await http().post(url('blocks')).send(block).expect(201);
    await http().delete(url(`units/${id}`)).expect(204);
    expect(await prisma.room.count({ where: { id } })).toBe(0);
    expect(await prisma.unavailableRoom.count({ where: { roomId: id } })).toBe(0);
    expect((await http().delete(url(`units/${id}`)).expect(404)).body.code).toBe('unit_not_found');
  });

  it('never leaves a block behind when a unit is blocked and deleted at once', async () => {
    const { id } = (await http().post(url('units')).send(unit()).expect(201)).body;
    const block = { unitIds: [id], startDate: '2030-01-01', endDate: '2030-01-02', reason: 'other' };
    const [blocked, deleted] = await Promise.all([http().post(url('blocks')).send(block), http().delete(url(`units/${id}`))]);
    expect(deleted.status).toBe(204);
    expect([201, 422]).toContain(blocked.status);
    expect(await prisma.unavailableRoom.count({ where: { roomId: id } })).toBe(0);
  });

  it('deletes a room type only once it has no units', async () => {
    const type = (await http().post(url('room-types')).send({ name: 'Short-lived' }).expect(201)).body;
    const { id } = (await http().post(url('units')).send(unit({ roomTypeId: type.id })).expect(201)).body;
    const refused = await http().delete(url(`room-types/${type.id}`)).expect(409);
    expect(refused.body).toMatchObject({ code: 'room_type_has_units', message: expect.stringContaining('still has units') });
    await http().delete(url(`units/${id}`)).expect(204);
    await http().delete(url(`room-types/${type.id}`)).expect(204);
    expect((await http().delete(url(`room-types/${type.id}`)).expect(404)).body.code).toBe('room_type_not_found');
  });

  it("hides another company's property, rooms and room types", async () => {
    for (const path of ['units', 'room-types']) {
      expect((await http().get(url(path, otherSlug)).expect(404)).body.code).toBe('property_not_found');
    }
    expect((await http().post(url('units', otherSlug)).send(unit()).expect(404)).body.code).toBe('property_not_found');
    expect((await http().put(url(`units/${otherRoomId}`)).send(unit()).expect(404)).body.code).toBe('unit_not_found');
    expect((await http().put(url(`room-types/${otherRoomTypeId}`)).send({ name: 'x' }).expect(404)).body.code).toBe('room_type_not_found');
    const wrongType = await http().post(url('units')).send(unit({ roomTypeId: otherRoomTypeId })).expect(422);
    expect(wrongType.body.fieldErrors).toEqual({ roomTypeId: 'Choose a room type.' });
    expect((await http().delete(url(`units/${otherRoomId}`)).expect(404)).body.code).toBe('unit_not_found');
    expect((await http().delete(url(`room-types/${otherRoomTypeId}`)).expect(404)).body.code).toBe('room_type_not_found');
    expect(await prisma.room.count({ where: { id: otherRoomId } })).toBe(1);
    expect((await http().put(url('units/not-an-id')).send(unit()).expect(404)).body.code).toBe('unit_not_found');
  });
});
