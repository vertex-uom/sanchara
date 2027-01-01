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
import { SubscriptionsService } from '../src/modules/subscriptions/subscriptions.service.js';
import type { DayFacts } from '../src/modules/reports/kpi-math.js';
import {
  addDays,
  colomboToday,
  daysBetween,
} from '../src/modules/reports/report-periods.js';
import { ReportSource } from '../src/modules/reports/report-source.js';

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

const PLAN = { STARTER: 1, STANDARD: 2, PRO: 3 } as const;
const lkr = (rupees: number) => ({
  currency: 'LKR',
  amountMinor: rupees * 100,
});

// Sample figures for every property: Deluxe has 2 units (1 sold a night at
// 20,000), Standard 3 units (all sold at 12,000). Before the last 30 days
// Deluxe sold nothing, so occupancy was 60% then and 80% now.
class SampleReportSource extends ReportSource {
  roomTypes() {
    return Promise.resolve([
      { id: 'deluxe', name: 'Deluxe' },
      { id: 'standard', name: 'Standard' },
    ]);
  }
  facts(_propertyId: string, from: string, to: string) {
    const recent = addDays(colomboToday(), -29);
    return Promise.resolve(
      daysBetween({ from, to }).flatMap((date): DayFacts[] => [
        {
          date,
          roomTypeId: 'deluxe',
          available: 2,
          sold: date >= recent ? 1 : 0,
          revenue: date >= recent ? [lkr(20_000)] : [],
        },
        {
          date,
          roomTypeId: 'standard',
          available: 3,
          sold: 3,
          revenue: [lkr(36_000)],
        },
      ]),
    );
  }
}

describe('Reports and Overview (e2e)', () => {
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
      .overrideProvider(ReportSource)
      .useValue(new SampleReportSource())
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
  // A Sri Lanka day as a moment (06:00 there).
  const at = (day: string) => new Date(`${day}T06:00:00+05:30`);

  async function subscribed(
    subdomain: string,
    plan: number = PLAN.STANDARD,
    startedOn = addDays(today, -5),
  ) {
    const setup = await companyWithProperty(subdomain);
    const subscription = await app
      .get(SubscriptionsService)
      .start(setup.company.id, plan);
    await app.get(PrismaService).subscription.update({
      where: { id: subscription.id },
      data: { status: 'ACTIVE', startedAt: at(startedOn) },
    });
    return setup;
  }

  it('works out each KPI card for a period, with the change and a daily sparkline', async () => {
    const { propertyId, owner } = await subscribed('palm');
    const kpi = async (key: string) =>
      (
        await get(
          `/properties/${propertyId}/kpis/${key}?period=last-30-days`,
          owner,
        ).expect(200)
      ).body;

    expect(await kpi('occupancy')).toEqual({
      key: 'occupancy',
      period: 'last-30-days',
      value: { kind: 'ratio', ratio: 0.8 },
      change: { ratio: 0.3333, comparisonLabel: 'vs previous 30 days' },
      series: Array.from({ length: 30 }, () => 0.8),
    });
    expect((await kpi('adr')).value).toEqual({
      kind: 'money',
      amounts: [lkr(14_000)],
    });
    expect((await kpi('revpar')).value).toEqual({
      kind: 'money',
      amounts: [lkr(11_200)],
    });
    expect((await kpi('roomNightsSold')).value).toEqual({
      kind: 'count',
      count: 120,
    });
    // No period: this month.
    expect(
      (await get(`/properties/${propertyId}/kpis/occupancy`, owner).expect(200))
        .body.period,
    ).toBe('this-month');

    await get(`/properties/${propertyId}/kpis/profit`, owner).expect(404);
    await get(
      `/properties/${propertyId}/kpis/occupancy?period=forever`,
      owner,
    ).expect(400);
  });

  it('builds the occupancy report for a range and room type', async () => {
    const { propertyId, owner } = await subscribed('palm');
    const from = addDays(today, -6);
    const report = (
      await get(
        `/properties/${propertyId}/reports?from=${from}&to=${today}`,
        owner,
      ).expect(200)
    ).body;

    expect(report.reports).toEqual([
      'occupancy',
      'revenue',
      'tax',
      'cancellations',
      'reviews',
    ]);
    expect(report.roomTypes).toEqual([
      { id: 'deluxe', name: 'Deluxe' },
      { id: 'standard', name: 'Standard' },
    ]);
    expect(report.occupancy.kpis).toEqual({
      occupancy: { kind: 'ratio', ratio: 0.8 },
      adr: { kind: 'money', amounts: [lkr(14_000)] },
      revpar: { kind: 'money', amounts: [lkr(11_200)] },
      roomNightsSold: { kind: 'count', count: 28 },
    });
    expect(report.occupancy.byDay).toEqual(
      daysBetween({ from, to: today }).map((date) => ({ date, ratio: 0.8 })),
    );
    expect(report.occupancy.byRoomType).toEqual([
      { id: 'deluxe', name: 'Deluxe', ratio: 0.5 },
      { id: 'standard', name: 'Standard', ratio: 1 },
    ]);

    const deluxe = (
      await get(
        `/properties/${propertyId}/reports?from=${from}&to=${today}&roomType=deluxe`,
        owner,
      ).expect(200)
    ).body.occupancy;
    expect(deluxe.kpis.occupancy).toEqual({ kind: 'ratio', ratio: 0.5 });
    expect(deluxe.byRoomType).toEqual([
      { id: 'deluxe', name: 'Deluxe', ratio: 0.5 },
    ]);
    // A room type with no units in the range has nothing to report.
    expect(
      (
        await get(
          `/properties/${propertyId}/reports?from=${from}&to=${today}&roomType=villa`,
          owner,
        ).expect(200)
      ).body.occupancy,
    ).toBeNull();
  });

  it('shows no reports on a plan without them, and checks the range', async () => {
    const { propertyId, owner } = await subscribed('palm', PLAN.STARTER);
    expect(
      (
        await get(
          `/properties/${propertyId}/reports?from=${today}&to=${today}`,
          owner,
        ).expect(200)
      ).body,
    ).toMatchObject({ reports: [], occupancy: null });

    const backwards = await get(
      `/properties/${propertyId}/reports?from=2026-12-10&to=2026-12-01`,
      owner,
    ).expect(400);
    expect(backwards.body.fieldErrors).toEqual({
      to: ['The end date must be on or after the start date.'],
    });
    await get(
      `/properties/${propertyId}/reports?from=2025-01-01&to=2026-12-01`,
      owner,
    ).expect(400);
    await get(`/properties/${propertyId}/reports`, owner).expect(400);
  });

  it('reports are Owner only; KPI cards are for the Owner and Manager; other companies read as not found', async () => {
    const { propertyId, owner } = await subscribed('palm');
    const manager = await addStaff(
      owner,
      'manager@palm.example.com',
      'manager',
    );
    const desk = await addStaff(owner, 'desk@palm.example.com', 'front-desk');
    const { propertyId: theirs } = await subscribed('lagoon');

    await get(`/properties/${propertyId}/kpis/occupancy`, manager).expect(200);
    expect(
      (
        await get(
          `/properties/${propertyId}/reports?from=${today}&to=${today}`,
          manager,
        ).expect(403)
      ).body.code,
    ).toBe('FORBIDDEN');
    await get(`/properties/${propertyId}/kpis/occupancy`, desk).expect(403);
    await get(`/properties/${theirs}/kpis/occupancy`, owner).expect(404);
    await get(
      `/properties/${theirs}/reports?from=${today}&to=${today}`,
      owner,
    ).expect(404);
  });

  it('needs attention: the renewal within a week, unless cancelled', async () => {
    const soon = await subscribed('palm', PLAN.STANDARD, addDays(today, -25));
    const items = (
      await get(`/properties/${soon.propertyId}/attention`, soon.owner).expect(
        200,
      )
    ).body.items;
    expect(items).toEqual([
      {
        id: 'subscription-renewal',
        kind: 'subscription-renewal',
        renewsOn: expect.any(String),
      },
    ]);
    const daysAway =
      (Date.parse(items[0].renewsOn) - Date.parse(today)) / 86_400_000;
    expect(daysAway).toBeGreaterThan(0);
    expect(daysAway).toBeLessThanOrEqual(7);

    await post('/subscription/cancel', {}, soon.owner).expect(200);
    expect(
      (
        await get(
          `/properties/${soon.propertyId}/attention`,
          soon.owner,
        ).expect(200)
      ).body.items,
    ).toEqual([]);

    const later = await subscribed('lagoon');
    expect(
      (
        await get(
          `/properties/${later.propertyId}/attention`,
          later.owner,
        ).expect(200)
      ).body.items,
    ).toEqual([]);
  });

  it('needs attention works without a subscription, and is for the Owner and Manager', async () => {
    const { propertyId, owner } = await companyWithProperty('palm');
    expect(
      (await get(`/properties/${propertyId}/attention`, owner).expect(200)).body
        .items,
    ).toEqual([]);
    const manager = await addStaff(
      owner,
      'manager@palm.example.com',
      'manager',
    );
    const desk = await addStaff(owner, 'desk@palm.example.com', 'front-desk');
    await get(`/properties/${propertyId}/attention`, manager).expect(200);
    await get(`/properties/${propertyId}/attention`, desk).expect(403);
  });
});
