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

const PEAK = { name: 'Peak season', from: '2026-12-01', to: '2027-02-28' };

// Today as a Sri Lanka calendar day (UTC+05:30, no daylight saving).
const colomboToday = () =>
  new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);

describe('Audit Trail (e2e)', () => {
  let app: NestExpressApplication;
  let http: ReturnType<NestExpressApplication['getHttpServer']>;
  const mail = new CapturingMailSender();

  const auth = <T extends request.Test>(call: T, token: string) =>
    call.set('Authorization', `Bearer ${token}`);
  const get = (path: string, token: string) =>
    auth(request(http).get(`/v1${path}`), token);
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

  const today = colomboToday();
  const trail = (propertyId: string, token: string, filters = '') =>
    get(
      `/properties/${propertyId}/audit?from=${today}&to=${today}${filters}`,
      token,
    );

  // Owner invites a Manager and Front Desk (company-wide entries), adds a season;
  // the Manager adds a package; a second property of the same company gets a season too.
  async function busyCompany() {
    const { company, propertyId, owner } = await companyWithProperty('palm');
    const manager = await addStaff(
      owner,
      'manager@palm.example.com',
      'manager',
    );
    const desk = await addStaff(owner, 'desk@palm.example.com', 'front-desk');
    const galle = await app
      .get(PrismaService)
      .district.findUniqueOrThrow({ where: { name: 'Galle' } });
    const other = await app.get(PropertiesService).create({
      companyId: company.id,
      propertyTypeId: 1,
      name: 'Palm Annex',
      address: {
        line1: '2 Main Street',
        line2: null,
        city: 'Galle',
        districtId: galle.id,
        postalCode: null,
      },
    });
    await post(`/properties/${propertyId}/seasons`, PEAK, owner).expect(201);
    await post(`/properties/${other.id}/seasons`, PEAK, owner).expect(201);
    await post(
      `/properties/${propertyId}/packages`,
      { name: 'Surf Camp', theme: 'surf', nights: 3 },
      manager,
    ).expect(201);
    const members = (await get('/staff', owner).expect(200)).body.members as {
      id: string;
      role: string;
    }[];
    const idOf = (role: string) =>
      members.find((member) => member.role === role)!.id;
    return {
      company,
      propertyId,
      otherId: other.id,
      owner,
      manager,
      desk,
      ownerId: idOf('owner'),
      managerId: idOf('manager'),
      deskId: idOf('front-desk'),
    };
  }

  it("shows this property's changes and company-wide staff changes, newest first, with counts", async () => {
    const { propertyId, owner, ownerId, managerId } = await busyCompany();
    const page = (await trail(propertyId, owner).expect(200)).body;

    expect(page).toMatchObject({
      total: 4,
      page: 1,
      pageSize: 25,
      counts: {
        all: 4,
        rate: 2,
        staff: 2,
        reservation: 0,
        payment: 0,
        refund: 0,
        block: 0,
      },
    });
    expect(page.entries.map((entry: { title: string }) => entry.title)).toEqual(
      [
        'Package "Surf Camp" created',
        'Season "Peak season" created',
        'Staff account "Staff Member" invited',
        'Staff account "Staff Member" invited',
      ],
    );
    expect(page.entries[0]).toEqual({
      id: expect.any(String),
      category: 'rate',
      action: 'created',
      occurredAt: expect.any(String),
      actor: { id: managerId, name: 'Staff Member', role: 'manager' },
      title: 'Package "Surf Camp" created',
      record: 'Package "Surf Camp"',
      summary: 'Name Surf Camp · Nights 3 · Status Draft',
      propertyId,
      unit: null,
      changes: expect.any(Array),
    });
    expect(page.entries[1]).toMatchObject({
      actor: { id: ownerId, role: 'owner' },
      summary: 'Name Peak season · From 1 Dec 2026 · To 28 Feb 2027',
    });
    expect(page.entries[2]).toMatchObject({
      category: 'staff',
      propertyId: null,
      summary: 'Role Front Desk · Status Invited',
    });
    expect(
      page.actors.map((person: { id: string }) => person.id).sort(),
    ).toEqual([ownerId, managerId].sort());
  });

  it('filters by category, person, role, action and search; counts ignore only the category', async () => {
    const { propertyId, owner, managerId } = await busyCompany();
    const titles = async (filters: string) =>
      (await trail(propertyId, owner, filters).expect(200)).body;

    const rates = await titles('&category=rate');
    expect(rates.entries).toHaveLength(2);
    expect(rates.counts).toMatchObject({ all: 4, rate: 2, staff: 2 });

    const byManager = await titles(`&staffId=${managerId}`);
    expect(
      byManager.entries.map((entry: { title: string }) => entry.title),
    ).toEqual(['Package "Surf Camp" created']);
    expect(byManager.counts).toMatchObject({ all: 1, rate: 1, staff: 0 });
    expect((await titles('&role=owner')).total).toBe(3);
    expect((await titles('&action=updated')).total).toBe(0);
    expect(
      (await titles('&q=surf')).entries.map(
        (entry: { record: string }) => entry.record,
      ),
    ).toEqual(['Package "Surf Camp"']);
    // A range that ends yesterday has nothing from today.
    const yesterday = new Date(Date.parse(`${today}T00:00:00Z`) - 86_400_000)
      .toISOString()
      .slice(0, 10);
    expect(
      (
        await get(
          `/properties/${propertyId}/audit?from=${yesterday}&to=${yesterday}`,
          owner,
        ).expect(200)
      ).body.total,
    ).toBe(0);
  });

  it('opens one record; other properties, other companies and settings changes read as not found', async () => {
    const { propertyId, otherId, owner } = await busyCompany();
    const first = (await trail(propertyId, owner).expect(200)).body.entries[0];
    expect(
      (
        await get(`/properties/${propertyId}/audit/${first.id}`, owner).expect(
          200,
        )
      ).body.entry,
    ).toEqual(first);

    const annexSeason = (
      await trail(otherId, owner, '&category=rate').expect(200)
    ).body.entries[0];
    expect(annexSeason.propertyId).toBe(otherId);
    await get(
      `/properties/${propertyId}/audit/${annexSeason.id}`,
      owner,
    ).expect(404);

    const { owner: theirOwner, propertyId: theirs } =
      await companyWithProperty('lagoon');
    await get(
      `/properties/${theirs}/audit?from=${today}&to=${today}`,
      owner,
    ).expect(404);
    await get(`/properties/${propertyId}/audit/${first.id}`, theirOwner).expect(
      404,
    );
  });

  it('recent activity is for the Owner and Manager; the trail is Owner only', async () => {
    const { propertyId, owner, manager, desk } = await busyCompany();
    const activity = (
      await get(`/properties/${propertyId}/activity`, manager).expect(200)
    ).body.entries;
    expect(activity).toHaveLength(3);
    expect(activity[0]).toEqual({
      id: expect.any(String),
      kind: 'rate',
      title: 'Package "Surf Camp" created',
      detail: 'Name Surf Camp · Nights 3 · Status Draft',
      occurredAt: expect.any(String),
      actor: { name: 'Staff Member', roleLabel: 'Manager' },
    });
    expect(
      (
        await get(`/properties/${propertyId}/activity?limit=10`, owner).expect(
          200,
        )
      ).body.entries,
    ).toHaveLength(4);

    expect((await trail(propertyId, manager).expect(403)).body.code).toBe(
      'FORBIDDEN',
    );
    await trail(propertyId, desk).expect(403);
    await get(`/properties/${propertyId}/activity`, desk).expect(403);
  });

  it('checks the date range', async () => {
    const { propertyId, owner } = await busyCompany();
    await get(`/properties/${propertyId}/audit`, owner).expect(400);
    const backwards = await get(
      `/properties/${propertyId}/audit?from=2026-12-10&to=2026-12-01`,
      owner,
    ).expect(400);
    expect(backwards.body.fieldErrors).toEqual({
      to: ['The end date must be on or after the start date.'],
    });
    const tooLong = await get(
      `/properties/${propertyId}/audit?from=2025-01-01&to=2026-12-01`,
      owner,
    ).expect(400);
    expect(tooLong.body.fieldErrors).toEqual({
      to: ['Choose a range of a year or less.'],
    });
    await trail(propertyId, owner, '&category=settings').expect(400);
  });

  it('still shows entries written before the shared format', async () => {
    const { company, propertyId, owner, ownerId, deskId } = await busyCompany();
    await app.get(PrismaService).auditEntry.create({
      data: {
        actorType: 'STAFF',
        actorId: ownerId,
        companyId: company.id,
        action: 'staff.role_changed',
        entityType: 'staff',
        entityId: deskId,
        details: { name: 'Kasun Silva', from: 'front-desk', to: 'manager' },
      },
    });
    const newest = (
      await trail(propertyId, owner, '&category=staff').expect(200)
    ).body.entries[0];
    expect(newest).toMatchObject({
      action: 'updated',
      title: 'Staff account "Kasun Silva" role changed',
      actor: { id: ownerId, role: 'owner' },
      propertyId: null,
      summary: 'Change front-desk → manager',
    });
  });
});
