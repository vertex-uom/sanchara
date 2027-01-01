import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { PrismaService } from '../src/common/prisma/prisma.service.js';
import { RedisService } from '../src/common/redis/redis.service.js';
import { AdminsService } from '../src/modules/auth/admins/admins.service.js';
import { PasswordService } from '../src/modules/auth/services/password.service.js';
import { MailSender, type PasswordResetMail, type StaffInviteMail } from '../src/modules/messaging/mail/mail-sender.js';
import { addDays, addMonths, colomboDay, toDateKey } from '../src/modules/subscriptions/billing.rules.js';
import { SubscriptionsService } from '../src/modules/subscriptions/subscriptions.service.js';

class CapturingMailSender extends MailSender {
  sendPasswordReset(_mail: PasswordResetMail) {
    return Promise.resolve();
  }
  sendStaffInvite(_mail: StaffInviteMail) {
    return Promise.resolve();
  }
}

const PASSWORD = 'correct horse battery';
const tokenOf = (url: string) => new URL(url).searchParams.get('token')!;
// Standard plan, LKR 6,900.00 a month.
const MONTHLY = 690000;

describe('Subscription billing (e2e)', () => {
  let app: NestExpressApplication;
  let http: ReturnType<NestExpressApplication['getHttpServer']>;
  let prisma: PrismaService;
  let adminToken: string;
  let today: Date;
  let sequence = 0;

  // The admin's session unless another token is given; null = signed out.
  const auth = <T extends request.Test>(call: T, token: string | null) => (token ? call.set('Authorization', `Bearer ${token}`) : call);
  const get = (path: string, token: string | null = adminToken) => auth(request(http).get(`/v1${path}`), token);
  const post = (path: string, body: Record<string, unknown>, token: string | null = adminToken) => auth(request(http).post(`/v1${path}`).send(body), token);
  const put = (path: string, body: Record<string, unknown>) => auth(request(http).put(`/v1${path}`).send(body), adminToken);
  const day = (offset: number) => toDateKey(addDays(today, offset));

  // A new company on the Standard plan; `billing` as the admin chose it.
  function createCompany(billing?: Record<string, unknown>) {
    sequence += 1;
    return post('/admin/companies', {
      company: { name: `Hotel ${sequence}`, subdomain: `hotel-${sequence}`, town: 'Ella', planCode: 'STANDARD' },
      property: { name: `Villa ${sequence}`, typeCode: 'VILLA', address: { line1: '1 Main Street', city: 'Ella', districtId: 22 } },
      owner: { fullName: 'Olivia Owner', email: `owner${sequence}@example.com`, phone: '+94 77 123 4567' },
      ...(billing ? { billing } : {}),
    });
  }
  const acceptInvite = (inviteUrl: string) => post('/auth/staff/invite/accept', { token: tokenOf(inviteUrl), password: PASSWORD, portal: 'owner' }, null);
  const detail = async (companyId: string) => (await get(`/admin/companies/${companyId}`).expect(200)).body.company;
  const pay = (companyId: string, body: Record<string, unknown>) => post(`/admin/companies/${companyId}/payments`, body);

  // Created and accepted by the Owner: { companyId, owner (session token) }.
  async function activeCompany(billing?: Record<string, unknown>) {
    const { body } = await createCompany(billing).expect(201);
    const accepted = await acceptInvite(body.invite.url).expect(200);
    return { companyId: body.company.id as string, owner: accepted.body.session.token as string, status: accepted.body.company.status as string };
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(MailSender).useValue(new CapturingMailSender()).compile();
    app = configureApp(moduleRef.createNestApplication<NestExpressApplication>());
    await app.init();
    http = app.getHttpServer();
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    await prisma.$executeRawUnsafe('TRUNCATE TABLE "companies", "platform_admins", "audit_entries", "guests" CASCADE');
    await app.get(RedisService).flushdb();
    const hash = await app.get(PasswordService).hash(PASSWORD);
    await app.get(AdminsService).create({ fullName: 'Kamala Silva', email: 'kamala@sanchara.example.com' }, hash);
    adminToken = (await post('/auth/admin/login', { email: 'kamala@sanchara.example.com', password: PASSWORD }, null).expect(200)).body.session.token as string;
    today = colomboDay(new Date());
  });

  afterAll(async () => {
    await app.close();
  });

  it('a new company gets a 14-day trial that starts when the Owner accepts', async () => {
    const { body } = await createCompany().expect(201);
    expect(body.billing).toEqual({ trialDays: 14, paidUntil: null, invoice: null });
    const companyId = body.company.id as string;
    expect((await detail(companyId)).billing).toMatchObject({ state: 'not-started', trialDays: 14, trialEndsOn: null, paidUntil: null, accessEndsOn: null, invoices: [] });

    const accepted = await acceptInvite(body.invite.url).expect(200);
    expect(accepted.body.company.status).toBe('active');
    const after = await detail(companyId);
    expect(after.subscription.status).toBe('pending');
    expect(after.billing).toMatchObject({
      state: 'trial',
      trialEndsOn: day(13),
      paidUntil: null,
      accessEndsOn: day(13),
      monthlyPrice: { amountMinor: MONTHLY, currency: 'LKR' },
    });
  });

  it('the admin chooses the trial length when creating the company', async () => {
    const { companyId } = await activeCompany({ trialDays: 30 });
    expect((await detail(companyId)).billing).toMatchObject({ state: 'trial', trialDays: 30, trialEndsOn: day(29) });
  });

  it('no trial and nothing paid: suspended for non-payment as soon as the Owner accepts, until a payment', async () => {
    const { companyId, owner, status } = await activeCompany({ trialDays: 0 });
    expect(status).toBe('suspended-non-payment');
    expect((await detail(companyId)).billing).toMatchObject({ state: 'ended', trialEndsOn: day(-1) });
    expect((await get('/staff', owner).expect(403)).body.code).toBe('COMPANY_SUSPENDED');

    const paid = (await pay(companyId, { months: 1, note: ' Bank transfer ' }).expect(201)).body.company;
    expect(paid.status).toBe('active');
    expect(paid.subscription.status).toBe('active');
    expect(paid.billing).toMatchObject({ state: 'paid', paidUntil: toDateKey(addDays(addMonths(today, 1), -1)) });
    expect(paid.billing.invoices).toEqual([
      {
        id: expect.any(String),
        number: expect.stringMatching(/^INV-\d{6}$/),
        periodStart: day(0),
        periodEnd: paid.billing.paidUntil,
        months: 1,
        amount: { amountMinor: MONTHLY, currency: 'LKR' },
        note: 'Bank transfer',
        recordedBy: 'Kamala Silva',
        paidAt: expect.any(String),
      },
    ]);
    expect(paid.history.map((entry: { kind: string; actor: string }) => [entry.kind, entry.actor])).toEqual([
      ['reactivated-payment', 'System'],
      ['suspended-nonpayment', 'System'],
    ]);
    await get('/staff', owner).expect(200);
    expect(await prisma.auditEntry.findMany({ where: { companyId, action: 'subscription.payment_recorded' } })).toEqual([
      expect.objectContaining({ actorType: 'PLATFORM_ADMIN', details: expect.objectContaining({ months: 1, amountMinor: MONTHLY, currency: 'LKR' }) }),
    ]);
  });

  it('already paid when created: the months start that day, with no trial', async () => {
    const { body } = await createCompany({ paidMonths: 12, paymentNote: 'Paid in cash at sign-up' }).expect(201);
    const paidUntil = toDateKey(addDays(addMonths(today, 12), -1));
    expect(body.billing).toMatchObject({ trialDays: 0, paidUntil, invoice: { months: 12, amount: { amountMinor: MONTHLY * 12, currency: 'LKR' }, note: 'Paid in cash at sign-up' } });
    const companyId = body.company.id as string;
    expect(await detail(companyId)).toMatchObject({ status: 'pending-setup', subscription: { status: 'active' }, billing: { state: 'paid', paidUntil } });

    expect((await acceptInvite(body.invite.url).expect(200)).body.company.status).toBe('active');
    expect((await detail(companyId)).billing).toMatchObject({ state: 'paid', accessEndsOn: paidUntil });
    expect(await prisma.auditEntry.findFirst({ where: { companyId, action: 'company.created' } })).toMatchObject({
      details: expect.objectContaining({ trialDays: 0, paidMonths: 12 }),
    });
  });

  it('a payment starts the day after the access already given', async () => {
    const { companyId } = await activeCompany();
    // During the trial: the paid time follows it.
    const first = (await pay(companyId, { months: 2 }).expect(201)).body.company.billing;
    expect(first.invoices[0]).toMatchObject({ periodStart: day(14), periodEnd: toDateKey(addDays(addMonths(addDays(today, 14), 2), -1)), amount: { amountMinor: MONTHLY * 2 } });
    expect(first).toMatchObject({ state: 'paid', trialEndsOn: day(13), paidUntil: first.invoices[0].periodEnd, accessEndsOn: first.invoices[0].periodEnd });

    // The next one follows the first.
    const second = (await pay(companyId, { months: 12 }).expect(201)).body.company.billing;
    expect(second.invoices).toHaveLength(2);
    expect(second.invoices[0].periodStart).toBe(toDateKey(addDays(new Date(`${first.paidUntil}T00:00:00.000Z`), 1)));
    expect(second.paidUntil).toBe(second.invoices[0].periodEnd);
    expect(second.invoices[0].number).not.toBe(second.invoices[1].number);
  });

  it('changes the trial: its length before the Owner accepts, its last day after', async () => {
    const { body } = await createCompany().expect(201);
    const companyId = body.company.id as string;
    const path = `/admin/companies/${companyId}/trial`;

    expect((await put(path, { endsOn: day(5) }).expect(400)).body.fieldErrors).toEqual({ days: [expect.any(String)] });
    expect((await put(path, { days: 7 }).expect(200)).body.company.billing).toMatchObject({ state: 'not-started', trialDays: 7 });
    await acceptInvite(body.invite.url).expect(200);
    expect((await detail(companyId)).billing.trialEndsOn).toBe(day(6));

    expect((await put(path, { days: 30 }).expect(400)).body.fieldErrors).toEqual({ endsOn: [expect.any(String)] });
    expect((await put(path, { endsOn: '2027-02-30' }).expect(400)).body.fieldErrors).toEqual({ endsOn: [expect.any(String)] });
    expect((await put(path, { endsOn: day(400) }).expect(400)).body.fieldErrors).toEqual({ endsOn: [expect.any(String)] });

    // A day in the past ends the trial now…
    const ended = (await put(path, { endsOn: day(-1) }).expect(200)).body.company;
    expect(ended).toMatchObject({ status: 'suspended-non-payment', billing: { state: 'ended' } });
    // …and a later one gives the access back, in the admin's name.
    const extended = (await put(path, { endsOn: day(20) }).expect(200)).body.company;
    expect(extended).toMatchObject({ status: 'active', billing: { state: 'trial', trialEndsOn: day(20) } });
    expect(extended.history[0]).toMatchObject({ kind: 'reactivated', actor: 'Kamala Silva' });
    expect(await prisma.auditEntry.count({ where: { companyId, action: 'subscription.trial_changed' } })).toBe(3);
  });

  it('the sweep suspends companies whose time is over, and only those', async () => {
    const trialOver = await activeCompany();
    const paidOver = await activeCompany();
    const onTrial = await activeCompany();
    const noEndDate = await activeCompany();
    const yesterday = addDays(today, -1);
    const current = (companyId: string) => ({ companyId, endedAt: null });
    await prisma.subscription.updateMany({ where: current(trialOver.companyId), data: { trialEndsOn: yesterday } });
    await prisma.subscription.updateMany({ where: current(paidOver.companyId), data: { trialEndsOn: addDays(today, -40), paidUntil: yesterday, status: 'ACTIVE' } });
    // From before billing: neither date.
    await prisma.subscription.updateMany({ where: current(noEndDate.companyId), data: { trialEndsOn: null } });

    const subscriptions = app.get(SubscriptionsService);
    expect(await subscriptions.suspendEnded()).toBe(2);
    expect(await subscriptions.suspendEnded()).toBe(0);

    expect(await detail(trialOver.companyId)).toMatchObject({ status: 'suspended-non-payment', history: [{ reason: 'Trial ended without a payment.' }] });
    expect(await detail(paidOver.companyId)).toMatchObject({ status: 'suspended-non-payment', history: [{ reason: 'Paid time ended without a new payment.' }] });
    expect(await detail(onTrial.companyId)).toMatchObject({ status: 'active' });
    expect(await detail(noEndDate.companyId)).toMatchObject({ status: 'active', billing: { state: 'no-end-date' } });
    // The last day itself still has access.
    await prisma.subscription.updateMany({ where: current(onTrial.companyId), data: { trialEndsOn: today } });
    expect(await subscriptions.suspendEnded()).toBe(0);
  });

  it('a payment does not lift a suspension by an admin', async () => {
    const { companyId } = await activeCompany();
    await post(`/admin/companies/${companyId}/suspend`, { reason: 'Terms of service violation.' }).expect(200);
    const paid = (await pay(companyId, { months: 1 }).expect(201)).body.company;
    expect(paid).toMatchObject({ status: 'suspended-by-admin', billing: { invoices: [{ months: 1 }] } });
  });

  it('refuses bad input and callers who are not admins', async () => {
    const created = await createCompany({ trialDays: 14, paidMonths: 3 }).expect(400);
    expect(created.body.fieldErrors).toEqual({ 'billing.trialDays': [expect.any(String)] });
    expect(Object.keys((await createCompany({ trialDays: 366, paidMonths: 0 }).expect(400)).body.fieldErrors).sort()).toEqual(['billing.paidMonths', 'billing.trialDays']);
    expect(await prisma.company.count()).toBe(0);

    const { companyId, owner } = await activeCompany();
    expect((await pay(companyId, { months: 0 }).expect(400)).body.fieldErrors).toEqual({ months: [expect.any(String)] });
    expect((await pay(companyId, { months: 37 }).expect(400)).body.fieldErrors).toEqual({ months: [expect.any(String)] });
    await pay('0190f5c2-0000-7000-8000-000000000000', { months: 1 }).expect(404);
    await post(`/admin/companies/${companyId}/payments`, { months: 1 }, owner).expect(401);
    await post(`/admin/companies/${companyId}/payments`, { months: 1 }, null).expect(401);
    expect(await prisma.subscriptionInvoice.count()).toBe(0);
  });
});
