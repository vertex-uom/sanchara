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
import { SubscriptionsService } from '../src/modules/subscriptions/subscriptions.service.js';

class SilentMailSender extends MailSender {
  sendPasswordReset(_mail: PasswordResetMail) {
    return Promise.resolve();
  }
  sendStaffInvite(_mail: StaffInviteMail) {
    return Promise.resolve();
  }
}

const PASSWORD = 'correct horse battery';
const DAY_MS = 24 * 60 * 60 * 1000;
const tokenOf = (url: string) => new URL(url).searchParams.get('token')!;

const CONTACT = { name: 'Tara Traveller', email: 'tara@example.com', subject: 'general-inquiry', message: 'Do you list homestays in Ella?' };
const WEBSITE_REQUEST = {
  contactName: 'Olivia Owner',
  phone: '+94 77 123 4567',
  email: 'olivia@example.com',
  contactMethod: 'whatsapp',
  goals: ['direct-bookings'],
  style: 'coastal',
  timing: 'one-week',
  notes: 'Six rooms near the beach.',
};

type Item = { id: string; type: string; severity: string; title: string; message: string; read: boolean; actionLabel?: string; href?: string };

describe('Admin notifications (e2e)', () => {
  let app: NestExpressApplication;
  let http: ReturnType<NestExpressApplication['getHttpServer']>;
  let prisma: PrismaService;
  let kamala: string;
  let nimal: string;
  let sequence = 0;

  // null = signed out.
  const auth = <T extends request.Test>(call: T, token: string | null) => (token ? call.set('Authorization', `Bearer ${token}`) : call);
  const get = (path: string, token: string | null) => auth(request(http).get(`/v1${path}`), token);
  const post = (path: string, body: Record<string, unknown>, token: string | null) => auth(request(http).post(`/v1${path}`).send(body), token);
  const feed = async (token: string) => (await get('/admin/notifications', token).expect(200)).body as { items: Item[]; unreadCount: number };

  async function admin(fullName: string, email: string) {
    await app.get(AdminsService).create({ fullName, email }, await app.get(PasswordService).hash(PASSWORD));
    return (await post('/auth/admin/login', { email, password: PASSWORD }, null).expect(200)).body.session.token as string;
  }

  // Created by an admin and accepted by the Owner: { companyId, owner (session token) }.
  async function activeCompany(billing?: Record<string, unknown>) {
    sequence += 1;
    const { body } = await post(
      '/admin/companies',
      {
        company: { name: `Hotel ${sequence}`, subdomain: `hotel-${sequence}`, town: 'Ella', planCode: 'STANDARD' },
        property: { name: `Villa ${sequence}`, typeCode: 'VILLA', address: { line1: '1 Main Street', city: 'Ella', districtId: 22 } },
        owner: { fullName: 'Olivia Owner', email: `owner${sequence}@example.com`, phone: '+94 77 123 4567' },
        ...(billing ? { billing } : {}),
      },
      kamala,
    ).expect(201);
    const accepted = await post('/auth/staff/invite/accept', { token: tokenOf(body.invite.url), password: PASSWORD, portal: 'owner' }, null).expect(200);
    return { companyId: body.company.id as string, name: `Hotel ${sequence}`, owner: accepted.body.session.token as string };
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(MailSender).useValue(new SilentMailSender()).compile();
    app = configureApp(moduleRef.createNestApplication<NestExpressApplication>());
    await app.init();
    http = app.getHttpServer();
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    await prisma.$executeRawUnsafe('TRUNCATE TABLE "admin_notifications", "contact_messages", "companies", "platform_admins", "audit_entries", "guests" CASCADE');
    await app.get(RedisService).flushdb();
    kamala = await admin('Kamala Silva', 'kamala@sanchara.example.com');
    nimal = await admin('Nimal Perera', 'nimal@sanchara.example.com');
  });

  afterAll(async () => {
    await app.close();
  });

  it('starts empty; creating a company rings nothing', async () => {
    expect(await feed(kamala)).toEqual({ items: [], unreadCount: 0 });
    await post(
      '/admin/companies',
      {
        company: { name: 'Hotel Quiet', subdomain: 'hotel-quiet', town: 'Ella', planCode: 'STANDARD' },
        property: { name: 'Villa Quiet', typeCode: 'VILLA', address: { line1: '1 Main Street', city: 'Ella', districtId: 22 } },
        owner: { fullName: 'Olivia Owner', email: 'quiet@example.com', phone: '+94 77 123 4567' },
      },
      kamala,
    ).expect(201);
    expect(await feed(kamala)).toEqual({ items: [], unreadCount: 0 });
  });

  it('the Owner accepting the invite, a website request and a contact message each ring the bell', async () => {
    const { companyId, name, owner } = await activeCompany();
    const sent = (await post('/website/assistance-request', WEBSITE_REQUEST, owner).expect(201)).body.request as { id: string; reference: string };
    await post('/contact', CONTACT, null).expect(202);

    const { items, unreadCount } = await feed(kamala);
    expect(unreadCount).toBe(3);
    expect(items).toEqual([
      {
        id: expect.any(String),
        type: 'system',
        severity: 'info',
        dashboard: 'admin',
        title: 'New contact message',
        message: 'Tara Traveller · General inquiry',
        createdAt: expect.any(String),
        read: false,
        actionLabel: 'View messages',
        href: '/contact-messages',
      },
      expect.objectContaining({
        type: 'website',
        severity: 'info',
        title: 'Website build requested',
        message: `${name} · ${sent.reference}`,
        actionLabel: 'View request',
        href: `/accounts/website-requests/${sent.id}`,
      }),
      expect.objectContaining({
        type: 'company',
        severity: 'success',
        title: 'Company onboarded',
        message: `The Owner of ${name} accepted the invite.`,
        actionLabel: 'View company',
        href: `/accounts/${companyId}`,
      }),
    ]);
  });

  it('a company locked for non-payment rings once, with the reason', async () => {
    const { companyId, name } = await activeCompany();
    await prisma.subscription.updateMany({ where: { companyId, endedAt: null }, data: { trialEndsOn: new Date(Date.now() - 3 * DAY_MS) } });
    const subscriptions = app.get(SubscriptionsService);
    expect(await subscriptions.suspendEnded()).toBe(1);
    expect(await subscriptions.suspendEnded()).toBe(0);

    const locked = (await feed(kamala)).items.filter((item) => item.type === 'subscription');
    expect(locked).toEqual([
      expect.objectContaining({
        severity: 'warning',
        title: 'Locked for non-payment',
        message: `${name}: Trial ended without a payment.`,
        href: `/accounts/${companyId}`,
      }),
    ]);
  });

  it('with no trial and nothing paid, accepting rings both onboarded and locked', async () => {
    await activeCompany({ trialDays: 0 });
    expect((await feed(kamala)).items.map((item) => item.title).sort()).toEqual(['Company onboarded', 'Locked for non-payment']);
  });

  it('every admin sees the same list; each has their own read state', async () => {
    await post('/contact', CONTACT, null).expect(202);
    await post('/contact', { ...CONTACT, email: 'sam@example.com', name: 'Sam Sender', subject: 'sales' }, null).expect(202);
    const [newest, oldest] = (await feed(kamala)).items;

    await post(`/admin/notifications/${oldest.id}/read`, {}, kamala).expect(204);
    // Reading again changes nothing.
    await post(`/admin/notifications/${oldest.id}/read`, {}, kamala).expect(204);
    const mine = await feed(kamala);
    expect(mine.unreadCount).toBe(1);
    expect(mine.items.map((item) => [item.id, item.read])).toEqual([
      [newest.id, false],
      [oldest.id, true],
    ]);
    expect(await feed(nimal)).toMatchObject({ unreadCount: 2, items: [{ read: false }, { read: false }] });

    await post('/admin/notifications/read-all', {}, nimal).expect(204);
    expect(await feed(nimal)).toMatchObject({ unreadCount: 0, items: [{ read: true }, { read: true }] });
    expect((await feed(kamala)).unreadCount).toBe(1);
    expect(await prisma.adminNotificationReceipt.count()).toBe(3);
  });

  it('shows the newest 30 of the last 30 days; the unread count covers them all', async () => {
    const row = (index: number, createdAt: Date) => ({ kind: 'contact.received', severity: 'INFO' as const, title: `Message ${index}`, message: 'Sender · Other', createdAt });
    const now = Date.now();
    await prisma.adminNotification.createMany({ data: Array.from({ length: 35 }, (_, index) => row(index, new Date(now - index * 60_000))) });
    const old = await prisma.adminNotification.create({ data: row(99, new Date(now - 31 * DAY_MS)), select: { id: true } });

    const { items, unreadCount } = await feed(kamala);
    expect(unreadCount).toBe(35);
    expect(items).toHaveLength(30);
    expect(items[0].title).toBe('Message 0');
    expect(items[29].title).toBe('Message 29');
    // No link was stored, so none is returned.
    expect(items[0]).not.toHaveProperty('href');
    expect(items[0]).not.toHaveProperty('actionLabel');

    expect((await post(`/admin/notifications/${old.id}/read`, {}, kamala).expect(404)).body.code).toBe('NOT_FOUND');
    await post('/admin/notifications/read-all', {}, kamala).expect(204);
    expect((await feed(kamala)).unreadCount).toBe(0);
  });

  it('a contact message refused by the rate limit rings nothing', async () => {
    for (let sent = 0; sent < 3; sent++) await post('/contact', CONTACT, null).expect(202);
    await post('/contact', CONTACT, null).expect(429);
    expect((await feed(kamala)).items).toHaveLength(3);
  });

  it('refuses unknown ids and callers who are not admins', async () => {
    const { owner } = await activeCompany();
    expect((await post('/admin/notifications/0190a1b2-0000-7000-8000-000000000000/read', {}, kamala).expect(404)).body.code).toBe('NOT_FOUND');
    await post('/admin/notifications/not-an-id/read', {}, kamala).expect(400);
    await get('/admin/notifications', null).expect(401);
    await get('/admin/notifications', owner).expect(401);
    await post('/admin/notifications/read-all', {}, owner).expect(401);
  });
});
