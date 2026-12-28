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
const LOW = { name: 'Low season', from: '2026-04-01', to: '2026-06-30' };

describe('Seasons (e2e)', () => {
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

  it('the Owner creates, lists, updates and deletes seasons; each change is audited', async () => {
    const { propertyId, owner } = await companyWithProperty('palm');
    const path = `/properties/${propertyId}/seasons`;

    const peak = (
      await post(path, { ...PEAK, name: '  Peak season  ' }, owner).expect(201)
    ).body.season;
    expect(peak).toEqual({ id: expect.any(String), ...PEAK });
    await post(path, LOW, owner).expect(201);

    const list = await get(path, owner).expect(200);
    expect(
      list.body.seasons.map((season: { name: string }) => season.name),
    ).toEqual(['Low season', 'Peak season']);

    const moved = await put(
      `${path}/${peak.id}`,
      { ...PEAK, from: '2026-12-05' },
      owner,
    ).expect(200);
    expect(moved.body.season).toEqual({
      id: peak.id,
      ...PEAK,
      from: '2026-12-05',
    });

    await del(`${path}/${peak.id}`, owner).expect(204);
    expect((await get(path, owner).expect(200)).body.seasons).toHaveLength(1);

    const audit = await app.get(PrismaService).auditEntry.findMany({
      where: { entityId: peak.id },
      orderBy: [{ occurredAt: 'asc' }, { id: 'asc' }],
    });
    expect(audit.map((entry) => entry.action)).toEqual([
      'season.created',
      'season.updated',
      'season.deleted',
    ]);
    expect(audit[1].details).toEqual({
      actorRole: 'owner',
      propertyId,
      record: 'Season "Peak season"',
      changes: [
        {
          field: 'From',
          before: { kind: 'date', date: '2026-12-01' },
          after: { kind: 'date', date: '2026-12-05' },
        },
      ],
    });
  });

  it('refuses overlapping dates, a duplicate name and impossible dates', async () => {
    const { propertyId, owner } = await companyWithProperty('palm');
    const path = `/properties/${propertyId}/seasons`;
    const peak = (await post(path, PEAK, owner).expect(201)).body.season;

    const overlap = await post(
      path,
      { name: 'Festival', from: '2027-02-28', to: '2027-03-10' },
      owner,
    ).expect(400);
    expect(overlap.body.fieldErrors).toEqual({
      from: ["These dates overlap Peak season. Seasons can't overlap."],
    });

    const duplicate = await post(
      path,
      { ...LOW, name: 'PEAK SEASON' },
      owner,
    ).expect(400);
    expect(duplicate.body.fieldErrors).toEqual({
      name: ['A season with this name already exists.'],
    });

    const backwards = await post(
      path,
      { ...LOW, from: '2026-06-30', to: '2026-04-01' },
      owner,
    ).expect(400);
    expect(backwards.body.fieldErrors).toEqual({
      to: ['The end date must be on or after the start date.'],
    });

    const notADay = await post(
      path,
      { ...LOW, from: '2026-02-30' },
      owner,
    ).expect(400);
    expect(notADay.body.fieldErrors).toEqual({
      from: ['Enter the start date.'],
    });

    await post(path, { ...LOW, to: '2027-06-30' }, owner).expect(400);
    await post(path, { ...LOW, extra: true }, owner).expect(400);

    // A season may keep its own dates when edited (it doesn't overlap itself).
    await put(`${path}/${peak.id}`, { ...PEAK, name: 'Peak' }, owner).expect(
      200,
    );
  });

  it('a Manager may manage seasons; Front Desk and signed-out callers may not', async () => {
    const { propertyId, owner } = await companyWithProperty('palm');
    const manager = await addStaff(
      owner,
      'manager@palm.example.com',
      'manager',
    );
    const desk = await addStaff(owner, 'desk@palm.example.com', 'front-desk');
    const path = `/properties/${propertyId}/seasons`;

    await post(path, PEAK, manager).expect(201);
    const refused = await get(path, desk).expect(403);
    expect(refused.body.code).toBe('FORBIDDEN');
    await post(path, LOW, desk).expect(403);
    await request(http).get(`/v1${path}`).expect(401);
  });

  it("another company's property and seasons read as not found", async () => {
    const { owner } = await companyWithProperty('palm');
    const { propertyId: theirs, owner: theirOwner } =
      await companyWithProperty('lagoon');
    const theirSeason = (
      await post(`/properties/${theirs}/seasons`, PEAK, theirOwner).expect(201)
    ).body.season;

    await get(`/properties/${theirs}/seasons`, owner).expect(404);
    await put(
      `/properties/${theirs}/seasons/${theirSeason.id}`,
      LOW,
      owner,
    ).expect(404);
    await del(`/properties/${theirs}/seasons/${theirSeason.id}`, owner).expect(
      404,
    );
    expect(
      (await get(`/properties/${theirs}/seasons`, theirOwner).expect(200)).body
        .seasons,
    ).toHaveLength(1);
  });
});
