import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { PrismaService } from '../src/common/prisma/prisma.service.js';
import { RedisService } from '../src/common/redis/redis.service.js';
import { CompaniesService } from '../src/modules/companies/companies.service.js';
import {
  MailSender,
  type PasswordResetMail,
  type StaffInviteMail,
} from '../src/modules/messaging/mail/mail-sender.js';
import { PropertiesService } from '../src/modules/properties/properties.service.js';
import { StaffInvitesService } from '../src/modules/staff/staff-invites.service.js';

class CapturingMailSender extends MailSender {
  readonly invites: StaffInviteMail[] = [];
  sendPasswordReset(_mail: PasswordResetMail) {
    return Promise.resolve();
  }
  sendStaffInvite(mail: StaffInviteMail) {
    this.invites.push(mail);
    return Promise.resolve();
  }
}

const PASSWORD = 'correct horse battery';
const tokenOf = (url: string) => new URL(url).searchParams.get('token')!;

const rupees = (amount: number) => amount * 100;

// A full save body: two days, online and pay-at-property items.
function surfCamp(version: number, days?: unknown[]) {
  return {
    version,
    name: '3-Night Surf Camp',
    tagline: 'Lessons and airport transfer',
    status: 'active',
    nights: 3,
    days: days ?? [
      {
        title: 'Day 1',
        note: 'Arrival',
        items: [
          {
            kind: 'room',
            name: 'Standard room',
            description: '3 nights',
            payment: 'online',
            priceMinor: rupees(27_000),
          },
          {
            kind: 'meal',
            name: 'Welcome dinner',
            payment: 'property',
            priceMinor: null,
          },
          {
            kind: 'transfer',
            name: 'Airport transfer',
            payment: 'online',
            priceMinor: rupees(6_000),
          },
        ],
      },
      {
        title: 'Day 2',
        note: 'Surf',
        items: [
          {
            kind: 'activity',
            name: 'Surf lesson',
            payment: 'online',
            priceMinor: rupees(6_000),
          },
        ],
      },
    ],
  };
}

describe('Packages (e2e)', () => {
  let app: NestExpressApplication;
  let http: ReturnType<NestExpressApplication['getHttpServer']>;
  const mail = new CapturingMailSender();

  const auth = <T extends request.Test>(call: T, token: string) =>
    call.set('Authorization', `Bearer ${token}`);
  const get = (path: string, token: string) =>
    auth(request(http).get(`/v1${path}`), token);
  const put = (path: string, body: Record<string, unknown>, token: string) =>
    auth(request(http).put(`/v1${path}`).send(body), token);
  const del = (path: string, token: string) =>
    auth(request(http).delete(`/v1${path}`), token);
  const post = (
    path: string,
    body: Record<string, unknown>,
    token?: string,
  ) => {
    const call = request(http).post(`/v1${path}`).send(body);
    return token ? auth(call, token) : call;
  };
  const accept = (portal: string) =>
    post('/auth/staff/invite/accept', {
      token: tokenOf(mail.invites.at(-1)!.inviteUrl),
      password: PASSWORD,
      portal,
    });

  // A company with one property and an Owner who has signed in.
  async function companyWithProperty(subdomain: string) {
    const company = await app
      .get(CompaniesService)
      .create({ name: `Hotel ${subdomain}`, subdomain });
    const galle = await app
      .get(PrismaService)
      .district.findUniqueOrThrow({ where: { name: 'Galle' } });
    const property = await app.get(PropertiesService).create({
      companyId: company.id,
      propertyTypeId: 1,
      name: `${subdomain} House`,
      address: {
        line1: '1 Main Street',
        line2: null,
        city: 'Galle',
        districtId: galle.id,
        postalCode: null,
      },
    });
    await app.get(StaffInvitesService).inviteOwner(company.id, {
      fullName: 'Owner',
      email: `owner@${subdomain}.example.com`,
    });
    const owner = (await accept('owner').expect(200)).body.session
      .token as string;
    return { company, propertyId: property.id, owner };
  }

  async function addStaff(ownerToken: string, email: string, role: string) {
    await post(
      '/staff',
      { fullName: 'Staff Member', email, role },
      ownerToken,
    ).expect(201);
    return (await accept('staff').expect(200)).body.session.token as string;
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(MailSender)
      .useValue(mail)
      .compile();
    app = configureApp(
      moduleRef.createNestApplication<NestExpressApplication>(),
    );
    await app.init();
    http = app.getHttpServer();
  });

  beforeEach(async () => {
    await app
      .get(PrismaService)
      .$executeRawUnsafe(
        'TRUNCATE TABLE "companies", "guests", "audit_entries" CASCADE',
      );
    await app.get(RedisService).flushdb();
    mail.invites.length = 0;
  });

  afterAll(async () => {
    await app.close();
  });

  const base = (propertyId: string) => `/properties/${propertyId}/packages`;

  it('creates a draft, saves the itinerary with server-side totals, and lists it', async () => {
    const { propertyId, owner } = await companyWithProperty('palm');
    const created = (
      await post(
        base(propertyId),
        { name: ' Surf Camp ', theme: 'surf', nights: 3 },
        owner,
      ).expect(201)
    ).body.package;
    expect(created).toMatchObject({
      name: 'Surf Camp',
      theme: 'surf',
      status: 'draft',
      nights: 3,
      version: 1,
      days: [
        { id: expect.any(String), title: 'Day 1', note: 'Arrival', items: [] },
      ],
      totals: {
        payOnline: { amountMinor: 0, currency: 'LKR' },
        payOnlineUsd: { amountMinor: 0, currency: 'USD' },
        hasPayAtProperty: false,
      },
    });

    const saved = (
      await put(`${base(propertyId)}/${created.id}`, surfCamp(1), owner).expect(
        200,
      )
    ).body.package;
    expect(saved).toMatchObject({
      name: '3-Night Surf Camp',
      status: 'active',
      version: 2,
    });
    expect(saved.days.map((day: { title: string }) => day.title)).toEqual([
      'Day 1',
      'Day 2',
    ]);
    expect(saved.days[0].items[1]).toMatchObject({
      kind: 'meal',
      payment: 'property',
      price: null,
      availability: null,
    });
    // 27,000 + 6,000 + 6,000 rupees; 39,000 / 300 = 130 dollars.
    expect(saved.totals).toEqual({
      payOnline: { amountMinor: rupees(39_000), currency: 'LKR' },
      payOnlineUsd: { amountMinor: 13_000, currency: 'USD' },
      hasPayAtProperty: true,
    });
    expect(
      (await get(`${base(propertyId)}/${created.id}`, owner).expect(200)).body
        .package,
    ).toEqual(saved);

    await post(
      base(propertyId),
      { name: 'Hill Country Escape', theme: 'hill-country', nights: 2 },
      owner,
    ).expect(201);
    const list = (await get(base(propertyId), owner).expect(200)).body;
    expect(list.counts).toEqual({ all: 2, active: 1, draft: 1 });
    expect(list.packages[0]).toMatchObject({
      name: 'Hill Country Escape',
      theme: 'hill-country',
      status: 'draft',
      fromPrice: { amountMinor: 0, currency: 'LKR' },
    });
    expect(list.packages[1]).toMatchObject({
      name: '3-Night Surf Camp',
      fromPrice: { amountMinor: rupees(39_000), currency: 'LKR' },
    });

    // Status filter narrows the list; counts keep the search only.
    const drafts = (
      await get(`${base(propertyId)}?status=draft`, owner).expect(200)
    ).body;
    expect(drafts.packages.map((pkg: { name: string }) => pkg.name)).toEqual([
      'Hill Country Escape',
    ]);
    expect(drafts.counts).toEqual({ all: 2, active: 1, draft: 1 });
    const searched = (
      await get(`${base(propertyId)}?q=LESSONS`, owner).expect(200)
    ).body;
    expect(searched).toMatchObject({
      packages: [{ name: '3-Night Surf Camp' }],
      counts: { all: 1, active: 1, draft: 0 },
    });
  });

  it('keeps the ids of existing days and items, refuses a stale save, and audits changes', async () => {
    const { propertyId, owner } = await companyWithProperty('palm');
    const { id } = (
      await post(
        base(propertyId),
        { name: 'Surf Camp', theme: 'surf', nights: 3 },
        owner,
      ).expect(201)
    ).body.package;
    const first = (
      await put(`${base(propertyId)}/${id}`, surfCamp(1), owner).expect(200)
    ).body.package;

    // Drop day 2, keep day 1's items with their ids, add a new one.
    const day1 = first.days[0];
    const edited = surfCamp(2, [
      {
        id: day1.id,
        title: 'Day 1',
        note: 'Arrival',
        items: [
          ...day1.items.map(
            (item: {
              id: string;
              kind: string;
              name: string;
              description: string;
              payment: string;
              price: { amountMinor: number } | null;
            }) => ({
              id: item.id,
              kind: item.kind,
              name: item.name,
              description: item.description,
              payment: item.payment,
              priceMinor: item.price?.amountMinor ?? null,
            }),
          ),
          {
            id: 'new-row-1',
            kind: 'activity',
            name: 'Sunset yoga',
            payment: 'online',
            priceMinor: rupees(4_000),
          },
        ],
      },
    ]);
    const second = (
      await put(`${base(propertyId)}/${id}`, edited, owner).expect(200)
    ).body.package;
    expect(second.days).toHaveLength(1);
    expect(second.days[0].id).toBe(day1.id);
    expect(
      second.days[0].items.slice(0, 3).map((item: { id: string }) => item.id),
    ).toEqual(day1.items.map((item: { id: string }) => item.id));
    expect(second.days[0].items[3].id).not.toBe('new-row-1');

    const refused = await put(
      `${base(propertyId)}/${id}`,
      surfCamp(2),
      owner,
    ).expect(409);
    expect(refused.body.code).toBe('STALE');

    const audit = await app.get(PrismaService).auditEntry.findMany({
      where: { entityId: id },
      orderBy: [{ occurredAt: 'asc' }, { id: 'asc' }],
    });
    expect(audit.map((entry) => entry.action)).toEqual([
      'package.created',
      'package.updated',
      'package.updated',
    ]);
    expect(audit[2].details).toMatchObject({
      actorRole: 'owner',
      propertyId,
      record: 'Package "3-Night Surf Camp"',
      changes: [
        {
          field: 'Itinerary',
          before: { kind: 'text', text: '2 days, 4 items' },
          after: { kind: 'text', text: '1 day, 4 items' },
        },
        {
          field: 'Pay online',
          before: {
            kind: 'money',
            money: { amountMinor: rupees(39_000), currency: 'LKR' },
          },
          after: {
            kind: 'money',
            money: { amountMinor: rupees(37_000), currency: 'LKR' },
          },
        },
      ],
    });
  });

  it('checks prices, limits and that an active package can be booked', async () => {
    const { propertyId, owner } = await companyWithProperty('palm');
    const { id } = (
      await post(
        base(propertyId),
        { name: 'Surf Camp', theme: 'surf', nights: 3 },
        owner,
      ).expect(201)
    ).body.package;
    const path = `${base(propertyId)}/${id}`;

    const prices = await put(
      path,
      surfCamp(1, [
        {
          title: 'Day 1',
          items: [
            { kind: 'room', name: 'Room', payment: 'online', priceMinor: null },
            {
              kind: 'meal',
              name: 'Dinner',
              payment: 'property',
              priceMinor: 500,
            },
            {
              kind: 'transfer',
              name: 'Transfer',
              payment: 'online',
              priceMinor: 12_345,
            },
            { kind: 'activity', name: '', payment: 'online', priceMinor: 100 },
          ],
        },
      ]),
      owner,
    ).expect(400);
    expect(prices.body.fieldErrors).toEqual({
      'days.0.items.3.name': ['Enter the item name.'],
    });

    const rules = await put(
      path,
      surfCamp(1, [
        {
          title: 'Day 1',
          items: [
            { kind: 'room', name: 'Room', payment: 'online', priceMinor: null },
            {
              kind: 'meal',
              name: 'Dinner',
              payment: 'property',
              priceMinor: 500,
            },
            {
              kind: 'transfer',
              name: 'Transfer',
              payment: 'online',
              priceMinor: 12_345,
            },
          ],
        },
      ]),
      owner,
    ).expect(400);
    expect(rules.body.fieldErrors).toEqual({
      'days.0.items.0.priceMinor': ['Enter a price in whole rupees.'],
      'days.0.items.1.priceMinor': [
        'Items paid at the property have no price.',
      ],
      'days.0.items.2.priceMinor': ['Enter a price in whole rupees.'],
    });

    const unbookable = await put(
      path,
      surfCamp(1, [
        {
          title: 'Day 1',
          items: [
            {
              kind: 'meal',
              name: 'Dinner',
              payment: 'property',
              priceMinor: null,
            },
          ],
        },
      ]),
      owner,
    ).expect(400);
    expect(unbookable.body.fieldErrors).toEqual({
      status: [
        'An active package needs at least one item paid online. Save it as a draft for now.',
      ],
    });
    // The same itinerary is fine as a draft.
    await put(
      path,
      {
        ...surfCamp(1, [
          {
            title: 'Day 1',
            items: [
              {
                kind: 'meal',
                name: 'Dinner',
                payment: 'property',
                priceMinor: null,
              },
            ],
          },
        ]),
        status: 'draft',
      },
      owner,
    ).expect(200);

    await put(path, { ...surfCamp(2), days: [] }, owner).expect(400);
    await put(path, { ...surfCamp(2), nights: 31 }, owner).expect(400);
    await put(
      path,
      surfCamp(
        2,
        Array.from({ length: 15 }, (_, n) => ({
          title: `Day ${n + 1}`,
          items: [],
        })),
      ),
      owner,
    ).expect(400);
    await post(
      base(propertyId),
      { name: 'X', theme: 'beach', nights: 2 },
      owner,
    ).expect(400);
    await put(
      `${base(propertyId)}/0190a6d4-0000-7000-8000-000000000000`,
      surfCamp(1),
      owner,
    ).expect(404);
  });

  it('deletes a package and audits it', async () => {
    const { propertyId, owner } = await companyWithProperty('palm');
    const { id } = (
      await post(
        base(propertyId),
        { name: 'Surf Camp', theme: 'surf', nights: 3 },
        owner,
      ).expect(201)
    ).body.package;
    await put(`${base(propertyId)}/${id}`, surfCamp(1), owner).expect(200);
    await del(`${base(propertyId)}/${id}`, owner).expect(204);
    await get(`${base(propertyId)}/${id}`, owner).expect(404);
    await del(`${base(propertyId)}/${id}`, owner).expect(404);
    expect(await app.get(PrismaService).packageItem.count()).toBe(0);
    const deleted = await app
      .get(PrismaService)
      .auditEntry.findFirstOrThrow({ where: { action: 'package.deleted' } });
    expect(deleted.details).toMatchObject({
      record: 'Package "3-Night Surf Camp"',
    });
  });

  it('a Manager may manage packages; Front Desk may not; other companies read as not found', async () => {
    const { propertyId, owner } = await companyWithProperty('palm');
    const manager = await addStaff(
      owner,
      'manager@palm.example.com',
      'manager',
    );
    const desk = await addStaff(owner, 'desk@palm.example.com', 'front-desk');
    const { propertyId: theirs, owner: theirOwner } =
      await companyWithProperty('lagoon');
    const theirPackage = (
      await post(
        base(theirs),
        { name: 'Lagoon Escape', theme: 'general', nights: 2 },
        theirOwner,
      ).expect(201)
    ).body.package;

    const { id } = (
      await post(
        base(propertyId),
        { name: 'Surf Camp', theme: 'surf', nights: 3 },
        manager,
      ).expect(201)
    ).body.package;
    await put(`${base(propertyId)}/${id}`, surfCamp(1), manager).expect(200);

    expect((await get(base(propertyId), desk).expect(403)).body.code).toBe(
      'FORBIDDEN',
    );
    await post(
      base(propertyId),
      { name: 'X', theme: 'surf', nights: 1 },
      desk,
    ).expect(403);

    await get(base(theirs), owner).expect(404);
    await get(`${base(theirs)}/${theirPackage.id}`, owner).expect(404);
    await put(`${base(theirs)}/${theirPackage.id}`, surfCamp(1), owner).expect(
      404,
    );
    await del(`${base(theirs)}/${theirPackage.id}`, owner).expect(404);
    // Their package doesn't show up under our property either.
    await get(`${base(propertyId)}/${theirPackage.id}`, owner).expect(404);
  });
});
