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

describe('Rates (e2e)', () => {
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

  // Loads the page's grid; the first call also makes the default plan.
  const view = (
    propertyId: string,
    token: string,
    query = 'residency=resident',
  ) => get(`/properties/${propertyId}/rates?${query}`, token);
  const save = (
    propertyId: string,
    body: Record<string, unknown>,
    token: string,
  ) => put(`/properties/${propertyId}/rates`, body, token);

  it('starts with a Standard rate plan, saves prices, and bumps the version', async () => {
    const { propertyId, owner } = await companyWithProperty('palm');
    const first = (await view(propertyId, owner).expect(200)).body;
    expect(first).toEqual({
      planId: expect.any(String),
      residency: 'resident',
      currency: 'LKR',
      version: 1,
      plans: [
        { id: first.planId, name: 'Standard rate', description: 'Room only.' },
      ],
      amounts: {},
    });
    const peak = (
      await post(`/properties/${propertyId}/seasons`, PEAK, owner).expect(201)
    ).body.season;

    const saved = await save(
      propertyId,
      {
        planId: first.planId,
        residency: 'resident',
        version: 1,
        amounts: {
          deluxe: { base: 1_800_000, [peak.id]: 2_600_000 },
          standard: { base: 1_200_000 },
        },
      },
      owner,
    ).expect(200);
    expect(saved.body).toEqual({ version: 2 });

    const after = (
      await view(
        propertyId,
        owner,
        `residency=resident&planId=${first.planId}`,
      ).expect(200)
    ).body;
    expect(after.version).toBe(2);
    expect(after.amounts).toEqual({
      deluxe: { base: 1_800_000, [peak.id]: 2_600_000 },
      standard: { base: 1_200_000 },
    });
    // Non-resident prices are separate.
    expect(
      (await view(propertyId, owner, 'residency=non-resident').expect(200))
        .body,
    ).toMatchObject({ currency: 'USD', amounts: {} });

    // Clearing a season cell removes it; the base stays.
    await save(
      propertyId,
      {
        planId: first.planId,
        residency: 'resident',
        version: 2,
        amounts: { deluxe: { [peak.id]: null } },
      },
      owner,
    ).expect(200);
    expect(
      (await view(propertyId, owner).expect(200)).body.amounts.deluxe,
    ).toEqual({ base: 1_800_000 });

    const audit = await app.get(PrismaService).auditEntry.findMany({
      where: { action: 'rates.updated' },
      orderBy: [{ occurredAt: 'asc' }, { id: 'asc' }],
    });
    expect(audit).toHaveLength(2);
    expect(audit[0].details).toMatchObject({
      actorRole: 'owner',
      propertyId,
      record: 'Rates: Standard rate, Resident (LKR)',
    });
    expect((audit[0].details as { changes: unknown[] }).changes).toContainEqual(
      {
        field: 'deluxe · Peak season',
        before: null,
        after: {
          kind: 'money',
          money: { amountMinor: 2_600_000, currency: 'LKR' },
        },
      },
    );
  });

  it('refuses a save from an out-of-date page', async () => {
    const { propertyId, owner } = await companyWithProperty('palm');
    const { planId } = (await view(propertyId, owner).expect(200)).body;
    await save(
      propertyId,
      {
        planId,
        residency: 'resident',
        version: 1,
        amounts: { deluxe: { base: 1_000_000 } },
      },
      owner,
    ).expect(200);
    const refused = await save(
      propertyId,
      {
        planId,
        residency: 'resident',
        version: 1,
        amounts: { deluxe: { base: 2_000_000 } },
      },
      owner,
    ).expect(409);
    expect(refused.body.code).toBe('STALE');
    // Saving the same prices again changes nothing and keeps the version.
    expect(
      (
        await save(
          propertyId,
          {
            planId,
            residency: 'resident',
            version: 2,
            amounts: { deluxe: { base: 1_000_000 } },
          },
          owner,
        ).expect(200)
      ).body,
    ).toEqual({ version: 2 });
  });

  it('checks every cell like the form does', async () => {
    const { propertyId, owner } = await companyWithProperty('palm');
    const { planId } = (await view(propertyId, owner).expect(200)).body;
    const unknownSeason = '0190a6d4-0000-7000-8000-000000000000';
    const refused = await save(
      propertyId,
      {
        planId,
        residency: 'resident',
        version: 1,
        amounts: {
          deluxe: { base: null, [unknownSeason]: 1_000_000 },
          standard: { base: 1_234_550 },
          'Bad Key!': { base: 100 },
        },
      },
      owner,
    ).expect(400);
    expect(refused.body.fieldErrors).toEqual({
      'rate:deluxe:base': ['Enter the base rate.'],
      [`rate:deluxe:${unknownSeason}`]: [
        'That season no longer exists. Reload the page.',
      ],
      'rate:standard:base': ['Enter a whole amount in rupees.'],
      'rate:Bad Key!': ['Unknown room type.'],
    });
    // Cents are fine in USD; zero and over the maximum are not.
    await save(
      propertyId,
      {
        planId,
        residency: 'non-resident',
        version: 1,
        amounts: { deluxe: { base: 12_050 } },
      },
      owner,
    ).expect(200);
    await save(
      propertyId,
      {
        planId,
        residency: 'non-resident',
        version: 2,
        amounts: { deluxe: { base: 0 } },
      },
      owner,
    ).expect(400);
    await save(
      propertyId,
      {
        planId,
        residency: 'non-resident',
        version: 2,
        amounts: { deluxe: { base: 1_000_000_001 } },
      },
      owner,
    ).expect(400);
    await save(
      propertyId,
      { planId: unknownSeason, residency: 'resident', version: 2, amounts: {} },
      owner,
    ).expect(404);
  });

  it('creates plans (optionally copying prices), refuses duplicates and more than 10', async () => {
    const { propertyId, owner } = await companyWithProperty('palm');
    const { planId: standard } = (await view(propertyId, owner).expect(200))
      .body;
    await save(
      propertyId,
      {
        planId: standard,
        residency: 'resident',
        version: 1,
        amounts: { deluxe: { base: 1_800_000 } },
      },
      owner,
    ).expect(200);

    const created = await post(
      `/properties/${propertyId}/rate-plans`,
      {
        name: ' Bed & Breakfast ',
        description: 'Room with breakfast.',
        copyFrom: standard,
      },
      owner,
    ).expect(201);
    expect(created.body.plan).toEqual({
      id: expect.any(String),
      name: 'Bed & Breakfast',
      description: 'Room with breakfast.',
    });
    const copied = (
      await view(
        propertyId,
        owner,
        `residency=resident&planId=${created.body.plan.id}`,
      ).expect(200)
    ).body;
    expect(copied).toMatchObject({
      planId: created.body.plan.id,
      version: 3,
      amounts: { deluxe: { base: 1_800_000 } },
    });
    expect(copied.plans.map((plan: { name: string }) => plan.name)).toEqual([
      'Standard rate',
      'Bed & Breakfast',
    ]);

    const duplicate = await post(
      `/properties/${propertyId}/rate-plans`,
      { name: 'bed & breakfast' },
      owner,
    ).expect(400);
    expect(duplicate.body.fieldErrors).toEqual({
      name: ['A rate plan with this name already exists.'],
    });
    await post(
      `/properties/${propertyId}/rate-plans`,
      { name: 'Copy', copyFrom: '0190a6d4-0000-7000-8000-000000000000' },
      owner,
    ).expect(400);

    for (let n = 3; n <= 10; n += 1)
      await post(
        `/properties/${propertyId}/rate-plans`,
        { name: `Plan ${n}` },
        owner,
      ).expect(201);
    const limit = await post(
      `/properties/${propertyId}/rate-plans`,
      { name: 'Plan 11' },
      owner,
    ).expect(409);
    expect(limit.body.code).toBe('LIMIT');
    expect(
      (await get(`/properties/${propertyId}/rate-plans`, owner).expect(200))
        .body.plans,
    ).toHaveLength(10);
  });

  it('deleting a season deletes its prices; the base stays', async () => {
    const { propertyId, owner } = await companyWithProperty('palm');
    const { planId } = (await view(propertyId, owner).expect(200)).body;
    const peak = (
      await post(`/properties/${propertyId}/seasons`, PEAK, owner).expect(201)
    ).body.season;
    await save(
      propertyId,
      {
        planId,
        residency: 'resident',
        version: 1,
        amounts: { deluxe: { base: 1_800_000, [peak.id]: 2_600_000 } },
      },
      owner,
    ).expect(200);

    await del(`/properties/${propertyId}/seasons/${peak.id}`, owner).expect(
      204,
    );
    expect((await view(propertyId, owner).expect(200)).body.amounts).toEqual({
      deluxe: { base: 1_800_000 },
    });
  });

  it('a Manager may manage rates and read taxes; Front Desk may not; other companies read as not found', async () => {
    const { propertyId, owner } = await companyWithProperty('palm');
    const manager = await addStaff(
      owner,
      'manager@palm.example.com',
      'manager',
    );
    const desk = await addStaff(owner, 'desk@palm.example.com', 'front-desk');
    const { propertyId: theirs } = await companyWithProperty('lagoon');

    const { planId } = (await view(propertyId, manager).expect(200)).body;
    await save(
      propertyId,
      {
        planId,
        residency: 'resident',
        version: 1,
        amounts: { deluxe: { base: 1_000_000 } },
      },
      manager,
    ).expect(200);
    await post(
      `/properties/${propertyId}/rate-plans`,
      { name: 'Half Board' },
      manager,
    ).expect(201);
    const taxes = await get('/tax-lines', manager).expect(200);
    expect(taxes.body.taxLines.map((line: { id: string }) => line.id)).toEqual([
      'service-charge',
      'tdl',
      'sscl',
      'vat',
    ]);

    expect((await view(propertyId, desk).expect(403)).body.code).toBe(
      'FORBIDDEN',
    );
    await save(
      propertyId,
      { planId, residency: 'resident', version: 2, amounts: {} },
      desk,
    ).expect(403);
    await get('/tax-lines', desk).expect(403);

    await view(theirs, owner).expect(404);
    await get(`/properties/${theirs}/rate-plans`, owner).expect(404);
    await save(
      theirs,
      { planId, residency: 'resident', version: 1, amounts: {} },
      owner,
    ).expect(404);
  });

  it('rejects a missing residency and unknown fields', async () => {
    const { propertyId, owner } = await companyWithProperty('palm');
    await get(`/properties/${propertyId}/rates`, owner).expect(400);
    await view(propertyId, owner, 'residency=tourist').expect(400);
    const { planId } = (await view(propertyId, owner).expect(200)).body;
    await save(
      propertyId,
      { planId, residency: 'resident', version: 1, amounts: {}, extra: 1 },
      owner,
    ).expect(400);
  });
});
