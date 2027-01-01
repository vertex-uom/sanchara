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

// Tiny but real images: the first bytes are what the API checks.
const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.from('png-body'),
]);
const JPEG = Buffer.concat([
  Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
  Buffer.from('jpeg-body'),
]);
const WEBP = Buffer.concat([
  Buffer.from('RIFF'),
  Buffer.from([0, 0, 0, 0]),
  Buffer.from('WEBPVP8 body'),
]);
const SVG = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
);

describe('Property media (e2e)', () => {
  let app: NestExpressApplication;
  let http: ReturnType<NestExpressApplication['getHttpServer']>;
  const mail = new CapturingMailSender();

  const auth = <T extends request.Test>(call: T, token: string) =>
    call.set('Authorization', `Bearer ${token}`);
  const get = (path: string, token: string) =>
    auth(request(http).get(`/v1${path}`), token);
  const put = (path: string, body: Record<string, unknown>, token: string) =>
    auth(request(http).put(`/v1${path}`).send(body), token);
  const upload = (
    method: 'put' | 'post',
    path: string,
    file: Buffer,
    name: string,
    token: string,
  ) =>
    auth(
      request(http)
        [method](`/v1${path}`)
        .attach('file', file, { filename: name, contentType: 'image/png' }),
      token,
    );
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

  const media = (propertyId: string) => `/properties/${propertyId}/media`;
  const fileAt = (url: string) => request(http).get(url);

  it('uploads, serves, replaces and removes the logo', async () => {
    const { propertyId, owner } = await companyWithProperty('palm');
    expect((await get(media(propertyId), owner).expect(200)).body).toEqual({
      logoUrl: null,
      images: [],
      coverImageId: null,
    });

    const first = (
      await upload(
        'put',
        `${media(propertyId)}/logo`,
        PNG,
        'logo.png',
        owner,
      ).expect(200)
    ).body;
    expect(first.logoUrl).toMatch(/^\/v1\/media\/[0-9a-f-]{36}$/);
    // Public, typed by its real content, cacheable forever.
    const served = await fileAt(first.logoUrl).expect(200);
    expect(served.headers['content-type']).toBe('image/png');
    expect(served.headers['cache-control']).toBe(
      'public, max-age=31536000, immutable',
    );
    expect(Buffer.from(served.body as Buffer).equals(PNG)).toBe(true);

    const second = (
      await upload(
        'put',
        `${media(propertyId)}/logo`,
        JPEG,
        'logo.jpg',
        owner,
      ).expect(200)
    ).body;
    expect(second.logoUrl).not.toBe(first.logoUrl);
    await fileAt(first.logoUrl).expect(404);
    expect(
      (await fileAt(second.logoUrl).expect(200)).headers['content-type'],
    ).toBe('image/jpeg');

    expect(
      (await del(`${media(propertyId)}/logo`, owner).expect(200)).body.logoUrl,
    ).toBeNull();
    const actions = (
      await app.get(PrismaService).auditEntry.findMany({
        where: { entityId: propertyId },
        orderBy: [{ occurredAt: 'asc' }, { id: 'asc' }],
      })
    ).map((entry) => entry.action);
    expect(actions).toEqual([
      'property.logo_changed',
      'property.logo_changed',
      'property.logo_removed',
    ]);
  });

  it('builds the gallery: first photo is the cover, captions, cover changes, removal', async () => {
    const { propertyId, owner } = await companyWithProperty('palm');
    const one = (
      await upload(
        'post',
        `${media(propertyId)}/images`,
        JPEG,
        'pool.jpg',
        owner,
      ).expect(201)
    ).body;
    expect(one.coverImageId).toBe(one.images[0].id);
    const two = (
      await upload(
        'post',
        `${media(propertyId)}/images`,
        WEBP,
        'room.webp',
        owner,
      ).expect(201)
    ).body;
    const [pool, room] = two.images as {
      id: string;
      url: string;
      caption: string;
    }[];
    expect(two.coverImageId).toBe(pool.id);
    expect((await fileAt(room.url).expect(200)).headers['content-type']).toBe(
      'image/webp',
    );

    const captioned = (
      await put(
        `${media(propertyId)}/captions`,
        {
          captions: {
            [pool.id]: '  Infinity pool  ',
            [room.id]: 'Deluxe room',
          },
        },
        owner,
      ).expect(200)
    ).body;
    expect(
      captioned.images.map((image: { caption: string }) => image.caption),
    ).toEqual(['Infinity pool', 'Deluxe room']);

    expect(
      (
        await put(
          `${media(propertyId)}/cover`,
          { imageId: room.id },
          owner,
        ).expect(200)
      ).body.coverImageId,
    ).toBe(room.id);
    // Removing the cover makes the next photo the cover.
    expect(
      (await del(`${media(propertyId)}/images/${room.id}`, owner).expect(200))
        .body,
    ).toMatchObject({ coverImageId: pool.id, images: [{ id: pool.id }] });
    await del(`${media(propertyId)}/images/${room.id}`, owner).expect(404);
    await put(`${media(propertyId)}/cover`, { imageId: room.id }, owner).expect(
      404,
    );

    // The property switcher shows the cover.
    const list = (await get('/properties', owner).expect(200)).body.properties;
    expect(list[0].imageUrl).toBe(pool.url);
  });

  it('checks each file by its content, its size, and the gallery limit', async () => {
    const { propertyId, owner } = await companyWithProperty('palm');
    const disguised = await upload(
      'put',
      `${media(propertyId)}/logo`,
      SVG,
      'logo.png',
      owner,
    ).expect(400);
    expect(disguised.body.fieldErrors).toEqual({
      logo: ['Choose a JPG or PNG image.'],
    });
    expect(
      (
        await upload(
          'put',
          `${media(propertyId)}/logo`,
          WEBP,
          'logo.webp',
          owner,
        ).expect(400)
      ).body.fieldErrors,
    ).toEqual({ logo: ['Choose a JPG or PNG image.'] });
    expect(
      (
        await auth(
          request(http).put(`/v1${media(propertyId)}/logo`),
          owner,
        ).expect(400)
      ).body.fieldErrors,
    ).toEqual({ logo: ['Choose an image to upload.'] });

    const big = Buffer.concat([PNG, Buffer.alloc(2 * 1024 * 1024)]);
    expect(
      (
        await upload(
          'post',
          `${media(propertyId)}/images`,
          big,
          'big.png',
          owner,
        ).expect(400)
      ).body.fieldErrors,
    ).toEqual({ image: ['Choose an image of 2MB or less.'] });

    for (let n = 0; n < 20; n += 1)
      await upload(
        'post',
        `${media(propertyId)}/images`,
        PNG,
        `p${n}.png`,
        owner,
      ).expect(201);
    expect(
      (
        await upload(
          'post',
          `${media(propertyId)}/images`,
          PNG,
          'p21.png',
          owner,
        ).expect(409)
      ).body.code,
    ).toBe('LIMIT');

    const long = await put(
      `${media(propertyId)}/captions`,
      { captions: { anything: 'x'.repeat(121) } },
      owner,
    ).expect(400);
    expect(long.body.fieldErrors).toEqual({
      'captions.anything': ['Use 120 characters or fewer.'],
    });
  });

  it('only the Owner manages media; other companies read as not found; files are public', async () => {
    const { propertyId, owner } = await companyWithProperty('palm');
    const manager = await addStaff(
      owner,
      'manager@palm.example.com',
      'manager',
    );
    const { propertyId: theirs, owner: theirOwner } =
      await companyWithProperty('lagoon');
    const theirLogo = (
      await upload(
        'put',
        `${media(theirs)}/logo`,
        PNG,
        'logo.png',
        theirOwner,
      ).expect(200)
    ).body.logoUrl as string;

    expect((await get(media(propertyId), manager).expect(403)).body.code).toBe(
      'FORBIDDEN',
    );
    await upload(
      'put',
      `${media(propertyId)}/logo`,
      PNG,
      'logo.png',
      manager,
    ).expect(403);
    await get(media(theirs), owner).expect(404);
    await upload('post', `${media(theirs)}/images`, PNG, 'x.png', owner).expect(
      404,
    );
    // Anyone can load an image by its URL (guest websites, confirmations).
    await fileAt(theirLogo).expect(200);
    await fileAt('/v1/media/0190a6d4-0000-7000-8000-000000000000').expect(404);
  });
});
