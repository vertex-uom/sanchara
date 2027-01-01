import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { PrismaService } from '../src/common/prisma/prisma.service.js';
import { RedisService } from '../src/common/redis/redis.service.js';
import type { Plan } from '../src/generated/prisma/client.js';
import { AdminsService } from '../src/modules/auth/admins/admins.service.js';
import { PasswordService } from '../src/modules/auth/services/password.service.js';
import { MailSender, type PasswordResetMail, type StaffInviteMail } from '../src/modules/messaging/mail/mail-sender.js';

class SilentMailSender extends MailSender {
  sendPasswordReset(_mail: PasswordResetMail) {
    return Promise.resolve();
  }
  sendStaffInvite(_mail: StaffInviteMail) {
    return Promise.resolve();
  }
}

const PASSWORD = 'correct horse battery';
const tokenOf = (url: string) => new URL(url).searchParams.get('token')!;
// The Standard plan as the migrations seed it.
const STANDARD = { monthlyPrice: '6900', limits: { properties: 3, units: 40, staffAccounts: 5 } };

describe('Platform configuration (e2e)', () => {
  let app: NestExpressApplication;
  let http: ReturnType<NestExpressApplication['getHttpServer']>;
  let prisma: PrismaService;
  let adminToken: string;
  let adminId: string;
  // Plans are reference data other e2e files rely on: put back after each test.
  let seeded: Plan[];
  let sequence = 0;

  // The admin's session unless another token is given; null = signed out.
  const auth = <T extends request.Test>(call: T, token: string | null) => (token ? call.set('Authorization', `Bearer ${token}`) : call);
  const get = (path: string, token: string | null = adminToken) => auth(request(http).get(`/v1${path}`), token);
  const post = (path: string, body: Record<string, unknown>, token: string | null = adminToken) => auth(request(http).post(`/v1${path}`).send(body), token);
  const put = (path: string, body: Record<string, unknown>, token: string | null = adminToken) => auth(request(http).put(`/v1${path}`).send(body), token);
  const configuration = async () => (await get('/admin/configuration').expect(200)).body;
  const plan = async (code: string) => (await configuration()).plans.find((item: { code: string }) => item.code === code);

  function createCompany(planCode: string) {
    sequence += 1;
    return post('/admin/companies', {
      company: { name: `Hotel ${sequence}`, subdomain: `hotel-${sequence}`, town: 'Ella', planCode },
      property: { name: `Villa ${sequence}`, typeCode: 'VILLA', address: { line1: '1 Main Street', city: 'Ella', districtId: 22 } },
      owner: { fullName: 'Olivia Owner', email: `owner${sequence}@example.com`, phone: '+94 77 123 4567' },
    });
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(MailSender).useValue(new SilentMailSender()).compile();
    app = configureApp(moduleRef.createNestApplication<NestExpressApplication>());
    await app.init();
    http = app.getHttpServer();
    prisma = app.get(PrismaService);
    seeded = await prisma.plan.findMany();
  });

  beforeEach(async () => {
    await prisma.$executeRawUnsafe('TRUNCATE TABLE "companies", "platform_admins", "audit_entries", "guests" CASCADE');
    await app.get(RedisService).flushdb();
    const hash = await app.get(PasswordService).hash(PASSWORD);
    adminId = (await app.get(AdminsService).create({ fullName: 'Kamala Silva', email: 'kamala@sanchara.example.com' }, hash)).id;
    adminToken = (await post('/auth/admin/login', { email: 'kamala@sanchara.example.com', password: PASSWORD }, null).expect(200)).body.session.token as string;
  });

  afterEach(async () => {
    for (const { id, ...data } of seeded) await prisma.plan.update({ where: { id }, data });
  });

  afterAll(async () => {
    await app.close();
  });

  it('lists the plans on offer with their details and how many companies are on each', async () => {
    await createCompany('STANDARD').expect(201);
    await createCompany('STANDARD').expect(201);
    await createCompany('PRO').expect(201);

    const { plans } = await configuration();
    expect(plans.map((item: { code: string; companies: number }) => [item.code, item.companies])).toEqual([
      ['STARTER', 0],
      ['STANDARD', 2],
      ['PRO', 1],
    ]);
    expect(plans[1]).toEqual({
      code: 'STANDARD',
      name: 'Standard',
      tagline: 'A few properties with managers and front desk.',
      monthlyPrice: { amountMinor: 690000, currency: 'LKR' },
      monthlyPriceText: '6900',
      limits: { properties: 3, units: 40, staffAccounts: 5 },
      reports: ['Occupancy', 'Arrivals & departures', 'Revenue by rate plan', 'Taxes collected'],
      companies: 2,
    });
    expect(plans[2].limits).toEqual({ properties: 10, units: 200, staffAccounts: null });
  });

  it('gives the platform domain with its reserved subdomains, and the website templates', async () => {
    const { domains, websiteTemplates } = await configuration();
    expect(domains.platformDomain).toEqual(expect.any(String));
    expect(domains.reserved).toEqual([
      { name: 'admin', purpose: expect.any(String) },
      { name: 'backoffice', purpose: expect.any(String) },
      { name: 'api', purpose: expect.any(String) },
      { name: 'www', purpose: expect.any(String) },
    ]);
    expect(websiteTemplates.map((template: { id: string }) => template.id)).toEqual(['coast', 'hillside', 'heritage', 'minimal']);
    expect(websiteTemplates[3]).toEqual({
      id: 'minimal',
      name: 'Minimal',
      description: expect.any(String),
      suitedTo: expect.any(String),
      pages: ['Home', 'Book'],
      companies: 0,
      updatedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
    });
  });

  it("an admin changes a plan's price and limits; the change is audited", async () => {
    const changed = await put('/admin/configuration/plans/STANDARD', { monthlyPrice: ' 7500.50 ', limits: { properties: 5, units: 40, staffAccounts: null } }).expect(200);
    expect(changed.body.plan).toMatchObject({
      code: 'STANDARD',
      monthlyPrice: { amountMinor: 750050, currency: 'LKR' },
      monthlyPriceText: '7500.50',
      limits: { properties: 5, units: 40, staffAccounts: null },
    });
    expect(await plan('STANDARD')).toEqual(changed.body.plan);
    // The other plans are untouched.
    expect(await plan('STARTER')).toMatchObject({ monthlyPrice: { amountMinor: 390000 }, limits: { properties: 1, units: 10, staffAccounts: 3 } });

    const audit = await prisma.auditEntry.findMany({ where: { action: 'plan.updated' } });
    expect(audit).toEqual([
      expect.objectContaining({
        actorType: 'PLATFORM_ADMIN',
        actorId: adminId,
        companyId: null,
        entityType: 'plan',
        entityId: '00000000-0000-0000-0000-000000000002',
        details: {
          plan: 'STANDARD',
          changes: { monthlyPriceMinor: { from: 690000, to: 750050 }, propertyLimit: { from: 3, to: 5 }, staffLimit: { from: 5, to: null } },
        },
      }),
    ]);
  });

  it('saving a plan unchanged records nothing', async () => {
    await put('/admin/configuration/plans/STANDARD', STANDARD).expect(200);
    await put('/admin/configuration/plans/STANDARD', { ...STANDARD, monthlyPrice: '6900.00' }).expect(200);
    expect(await prisma.auditEntry.count({ where: { action: 'plan.updated' } })).toBe(0);
  });

  it('the new price is what onboarding offers and what the next payment costs; recorded invoices keep their amount', async () => {
    const { body } = await createCompany('STANDARD').expect(201);
    const companyId = body.company.id as string;
    await post('/auth/staff/invite/accept', { token: tokenOf(body.invite.url), password: PASSWORD, portal: 'owner' }, null).expect(200);
    await post(`/admin/companies/${companyId}/payments`, { months: 1 }).expect(201);

    await put('/admin/configuration/plans/STANDARD', { ...STANDARD, monthlyPrice: '8000' }).expect(200);

    const options = (await get('/admin/onboarding/options').expect(200)).body;
    expect(options.plans.find((item: { code: string }) => item.code === 'STANDARD').monthlyPrice).toEqual({ amountMinor: 800000, currency: 'LKR' });
    const paid = (await post(`/admin/companies/${companyId}/payments`, { months: 2 }).expect(201)).body.company;
    expect(paid.billing.monthlyPrice).toEqual({ amountMinor: 800000, currency: 'LKR' });
    expect(paid.billing.invoices.map((invoice: { amount: { amountMinor: number } }) => invoice.amount.amountMinor)).toEqual([1600000, 690000]);
  });

  it('the staff limit an admin sets is the one invites are checked against', async () => {
    const { body } = await createCompany('STANDARD').expect(201);
    const owner = (await post('/auth/staff/invite/accept', { token: tokenOf(body.invite.url), password: PASSWORD, portal: 'owner' }, null).expect(200)).body.session.token as string;
    await put('/admin/configuration/plans/STANDARD', { ...STANDARD, limits: { ...STANDARD.limits, staffAccounts: 2 } }).expect(200);

    await post('/staff', { fullName: 'Kasun Silva', email: 'kasun@example.com', role: 'manager' }, owner).expect(201);
    expect((await post('/staff', { fullName: 'One More', email: 'more@example.com', role: 'front-desk' }, owner).expect(409)).body.code).toBe('LIMIT_REACHED');
  });

  it('refuses bad input, unknown plans and callers who are not admins', async () => {
    const bad = async (body: Record<string, unknown>) => (await put('/admin/configuration/plans/STANDARD', body).expect(400)).body.fieldErrors;
    expect(await bad({ ...STANDARD, monthlyPrice: '6,900' })).toHaveProperty('monthlyPrice');
    expect(await bad({ ...STANDARD, monthlyPrice: '-5' })).toHaveProperty('monthlyPrice');
    expect(await bad({ ...STANDARD, monthlyPrice: '500000.01' })).toHaveProperty('monthlyPrice');
    expect(await bad({ ...STANDARD, monthlyPrice: 6900 })).toHaveProperty('monthlyPrice');
    expect(await bad({ monthlyPrice: '6900' })).toHaveProperty('limits');
    expect(Object.keys(await bad({ monthlyPrice: '6900', limits: { properties: 0, units: 2.5, staffAccounts: 10000 } })).sort()).toEqual(['limits.properties', 'limits.staffAccounts', 'limits.units']);
    // Every limit must be given: a number, or null for no limit.
    expect(await bad({ monthlyPrice: '6900', limits: { properties: 3, units: 40 } })).toHaveProperty(['limits.staffAccounts']);
    expect(await bad({ ...STANDARD, name: 'Premium' })).toHaveProperty('name');
    expect(await plan('STANDARD')).toMatchObject({ monthlyPrice: { amountMinor: 690000 }, limits: STANDARD.limits });

    expect((await put('/admin/configuration/plans/PLATINUM', STANDARD).expect(404)).body.code).toBe('NOT_FOUND');
    await get('/admin/configuration', null).expect(401);
    await put('/admin/configuration/plans/STANDARD', STANDARD, null).expect(401);
    const { body } = await createCompany('STANDARD').expect(201);
    const owner = (await post('/auth/staff/invite/accept', { token: tokenOf(body.invite.url), password: PASSWORD, portal: 'owner' }, null).expect(200)).body.session.token as string;
    await get('/admin/configuration', owner).expect(401);
    await put('/admin/configuration/plans/STANDARD', STANDARD, owner).expect(401);
  });
});
