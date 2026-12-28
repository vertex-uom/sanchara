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

// Plan ids from the onboarding migration.
const PLAN = { STARTER: 1, STANDARD: 2, PRO: 3 } as const;

describe('Subscription & Plan (e2e)', () => {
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

  // A company on the Standard plan, started on a known day.
  async function subscribed(subdomain: string, plan: number = PLAN.STANDARD) {
    const setup = await companyWithProperty(subdomain);
    const subscription = await app
      .get(SubscriptionsService)
      .start(setup.company.id, plan);
    await app.get(PrismaService).subscription.update({
      where: { id: subscription.id },
      data: { status: 'ACTIVE', startedAt: new Date('2026-10-15T04:00:00Z') },
    });
    return { ...setup, subscriptionId: subscription.id };
  }

  const details = async (token: string) =>
    (await get('/subscription', token).expect(200)).body.subscription;

  it('shows the plan, renewal, usage, plans to choose from and invoices', async () => {
    const { owner } = await subscribed('palm');
    const subscription = await details(owner);
    expect(subscription).toMatchObject({
      plan: {
        id: 'STANDARD',
        name: 'Standard',
        price: { amountMinor: 690_000, currency: 'LKR' },
        limits: { properties: null, units: null, staff: 5 },
      },
      status: 'active',
      trialEndsOn: null,
      billingCycle: 'Monthly',
      scheduledPlan: null,
      invoices: [],
    });
    expect(subscription.renewsOn).toMatch(/^\d{4}-\d{2}-15$/);
    expect(subscription.usage).toEqual([
      { key: 'properties', label: 'Properties', used: 1, limit: null },
      { key: 'units', label: 'Units', used: 0, limit: null },
      { key: 'staff', label: 'Staff accounts', used: 1, limit: 5 },
    ]);
    expect(subscription.plans.map((plan: { id: string }) => plan.id)).toEqual([
      'STARTER',
      'STANDARD',
      'PRO',
    ]);
    expect(subscription.plans[0]).toMatchObject({
      limits: { properties: 1, units: null, staff: 3 },
      features: [
        { key: 'website', label: 'Booking website', included: true },
        { key: 'reports', label: 'Reports', included: false },
        { key: 'whatsapp', label: 'WhatsApp messages', included: false },
        {
          key: 'multiProperty',
          label: 'More than one property',
          included: false,
        },
        { key: 'auditTrail', label: 'Audit trail', included: true },
      ],
    });

    expect(
      (await get('/subscription/summary', owner).expect(200)).body,
    ).toEqual({
      planName: 'Standard',
      renewsOn: subscription.renewsOn,
      whatsapp: { used: 0, limit: 1000 },
    });
  });

  it('schedules a plan change for the renewal, drops it, and refuses a plan too small for today', async () => {
    const { owner } = await subscribed('palm');
    const pro = (
      await post('/subscription/plan', { planId: 'PRO' }, owner).expect(200)
    ).body.subscription;
    expect(pro.plan.id).toBe('STANDARD');
    expect(pro.scheduledPlan).toEqual({
      id: 'PRO',
      name: 'Pro',
      effectiveOn: pro.renewsOn,
    });

    const back = (
      await post('/subscription/plan', { planId: 'STANDARD' }, owner).expect(
        200,
      )
    ).body.subscription;
    expect(back.scheduledPlan).toBeNull();

    // Starter holds 3 staff accounts; the Owner plus 3 invites is 4.
    for (const name of ['a', 'b', 'c'])
      await post(
        '/staff',
        {
          fullName: 'Staff Member',
          email: `${name}@palm.example.com`,
          role: 'front-desk',
        },
        owner,
      ).expect(201);
    const refused = await post(
      '/subscription/plan',
      { planId: 'STARTER' },
      owner,
    ).expect(409);
    expect(refused.body).toMatchObject({
      code: 'OVER_LIMIT',
      message: "That plan can't hold your current staff accounts.",
    });

    await post('/subscription/plan', { planId: 'GOLD' }, owner).expect(404);
    await post('/subscription/plan', { planId: 'pro' }, owner).expect(400);

    const audit = await app.get(PrismaService).auditEntry.findMany({
      where: { entityType: 'subscription' },
      orderBy: [{ occurredAt: 'asc' }, { id: 'asc' }],
    });
    expect(audit.map((entry) => entry.action)).toEqual([
      'subscription.plan_change_scheduled',
      'subscription.plan_change_dropped',
    ]);
    expect(audit[0].details).toMatchObject({
      actorRole: 'owner',
      propertyId: null,
      record: 'Subscription',
      changes: [
        {
          field: 'Next plan',
          before: { kind: 'text', text: 'Standard' },
          after: { kind: 'text', text: 'Pro' },
        },
        { field: 'From' },
      ],
    });
  });

  it('cancels (usable until renewal), refuses plan changes while cancelled, and reactivates', async () => {
    const { owner } = await subscribed('palm');
    await post('/subscription/plan', { planId: 'PRO' }, owner).expect(200);
    const before = await details(owner);

    const cancelled = (
      await post('/subscription/cancel', {}, owner).expect(200)
    ).body.subscription;
    expect(cancelled).toMatchObject({
      status: 'cancelled',
      scheduledPlan: null,
      renewsOn: before.renewsOn,
    });
    expect(
      (await post('/subscription/plan', { planId: 'PRO' }, owner).expect(409))
        .body.code,
    ).toBe('CANCELLED');
    await post('/subscription/cancel', {}, owner).expect(200);

    expect(
      (await post('/subscription/reactivate', {}, owner).expect(200)).body
        .subscription.status,
    ).toBe('active');
    expect(
      (await post('/subscription/reactivate', {}, owner).expect(409)).body.code,
    ).toBe('NOT_CANCELLED');

    const actions = (
      await app.get(PrismaService).auditEntry.findMany({
        where: { entityType: 'subscription' },
        orderBy: [{ occurredAt: 'asc' }, { id: 'asc' }],
      })
    ).map((entry) => entry.action);
    expect(actions).toEqual([
      'subscription.plan_change_scheduled',
      'subscription.cancelled',
      'subscription.reactivated',
    ]);
  });

  it("lists and opens invoices, newest first; another company's invoice reads as not found", async () => {
    const { company, owner } = await subscribed('palm');
    const { company: theirs } = await subscribed('lagoon');
    const prisma = app.get(PrismaService);
    const invoice = (
      companyId: string,
      number: string,
      issuedOn: string,
      status: 'PAID' | 'DUE' | 'FAILED',
    ) =>
      prisma.invoice.create({
        data: {
          companyId,
          number,
          issuedOn: new Date(issuedOn),
          description: `Standard · ${issuedOn}`,
          amountMinor: 690_000,
          totalMinor: 690_000,
          status,
        },
      });
    await invoice(company.id, 'INV-2026-0001', '2026-10-15', 'PAID');
    const latest = await invoice(
      company.id,
      'INV-2026-0002',
      '2026-11-15',
      'DUE',
    );
    const other = await invoice(
      theirs.id,
      'INV-2026-0003',
      '2026-11-15',
      'PAID',
    );

    const { invoices } = await details(owner);
    expect(invoices.map((item: { number: string }) => item.number)).toEqual([
      'INV-2026-0002',
      'INV-2026-0001',
    ]);
    expect(invoices[0]).toEqual({
      id: latest.id,
      number: 'INV-2026-0002',
      issuedOn: '2026-11-15',
      description: 'Standard · 2026-11-15',
      amount: { amountMinor: 690_000, currency: 'LKR' },
      tax: null,
      total: { amountMinor: 690_000, currency: 'LKR' },
      status: 'due',
    });
    expect(
      (await get(`/subscription/invoices/${latest.id}`, owner).expect(200)).body
        .invoice,
    ).toEqual(invoices[0]);
    await get(`/subscription/invoices/${other.id}`, owner).expect(404);
  });

  it('every staff role reads; only the Owner changes', async () => {
    const { owner } = await subscribed('palm');
    const manager = await addStaff(
      owner,
      'manager@palm.example.com',
      'manager',
    );
    const desk = await addStaff(owner, 'desk@palm.example.com', 'front-desk');

    expect((await details(manager)).plan.id).toBe('STANDARD');
    expect(
      (await post('/subscription/plan', { planId: 'PRO' }, manager).expect(403))
        .body.code,
    ).toBe('FORBIDDEN');
    await post('/subscription/cancel', {}, manager).expect(403);
    expect((await details(desk)).plan.id).toBe('STANDARD');
    expect(
      (await get('/subscription/summary', desk).expect(200)).body.planName,
    ).toBe('Standard');
    await post('/subscription/reactivate', {}, desk).expect(403);
  });

  it("a suspended company's Owner can still use the page; nobody else can", async () => {
    const { company, owner } = await subscribed('palm');
    const manager = await addStaff(
      owner,
      'manager@palm.example.com',
      'manager',
    );
    await app.get(PrismaService).company.update({
      where: { id: company.id },
      data: { status: 'SUSPENDED_NON_PAYMENT' },
    });

    expect((await details(owner)).plan.id).toBe('STANDARD');
    await post('/subscription/cancel', {}, owner).expect(200);
    await get('/subscription', manager).expect(403);
    await get('/staff', owner).expect(403);
  });

  it('a company without a subscription reads as not found', async () => {
    const { owner } = await companyWithProperty('palm');
    await get('/subscription', owner).expect(404);
  });
});
