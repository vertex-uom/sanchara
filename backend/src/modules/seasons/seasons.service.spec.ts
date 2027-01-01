import { AppException } from '../../common/errors/app-exception.js';
import type { PrismaService } from '../../common/prisma/prisma.service.js';
import type { Season } from '../../generated/prisma/client.js';
import type { AuditService } from '../audit/audit.service.js';
import type { PropertiesService } from '../properties/properties.service.js';
import type { SignedInStaff } from '../staff/staff.service.js';
import type { SeasonsRepository } from './seasons.repository.js';
import { SeasonsService } from './seasons.service.js';

// A unit test with no database: every dependency is a stand-in, so only the
// service's own rules run.

const actor = {
  id: 'staff-1',
  role: 'owner',
  company: { id: 'company-1' },
} as SignedInStaff;
const PROPERTY = 'property-1';

const season = (overrides: Partial<Season> = {}): Season => ({
  id: 'season-1',
  companyId: 'company-1',
  propertyId: PROPERTY,
  name: 'Peak season',
  startsOn: new Date('2026-12-01'),
  endsOn: new Date('2027-02-28'),
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

function setup() {
  const repository = {
    lockProperty: vi.fn(),
    findByName: vi.fn().mockResolvedValue(null),
    findOverlapping: vi.fn().mockResolvedValue(null),
    find: vi.fn(),
    create: vi.fn((_company: string, _property: string, data: object) =>
      Promise.resolve(season(data)),
    ),
    update: vi.fn(),
    delete: vi.fn(),
  };
  const audit = { record: vi.fn() };
  const properties = { requireForCompany: vi.fn() };
  // Runs the transaction callback straight away with a stand-in client.
  const prisma = {
    $transaction: vi.fn((work: (tx: unknown) => unknown) => work({})),
  };
  const service = new SeasonsService(
    prisma as unknown as PrismaService,
    repository as unknown as SeasonsRepository,
    properties as unknown as PropertiesService,
    audit as unknown as AuditService,
  );
  return { service, repository, audit, properties };
}

// The field errors an AppException carries, or a failure if it threw something else.
async function fieldErrorsOf(promise: Promise<unknown>) {
  const error = await promise.then(
    () => null,
    (thrown: unknown) => thrown,
  );
  expect(error).toBeInstanceOf(AppException);
  return (error as AppException).fieldErrors;
}

describe('SeasonsService', () => {
  it('creates a season and audits it', async () => {
    const { service, repository, audit } = setup();
    const created = await service.create(actor, PROPERTY, {
      name: 'Peak season',
      from: '2026-12-01',
      to: '2027-02-28',
    });

    expect(created).toEqual({
      id: 'season-1',
      name: 'Peak season',
      from: '2026-12-01',
      to: '2027-02-28',
    });
    expect(repository.lockProperty).toHaveBeenCalledWith(PROPERTY, {});
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'season.created' }),
      {},
    );
  });

  it('refuses dates that overlap another season, naming it', async () => {
    const { service, repository, audit } = setup();
    repository.findOverlapping.mockResolvedValue(season({ name: 'Festival' }));

    expect(
      await fieldErrorsOf(
        service.create(actor, PROPERTY, {
          name: 'Peak',
          from: '2026-12-20',
          to: '2027-01-05',
        }),
      ),
    ).toEqual({
      from: ["These dates overlap Festival. Seasons can't overlap."],
    });
    expect(repository.create).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('refuses impossible and backwards dates before touching the database', async () => {
    const { service, repository } = setup();
    expect(
      await fieldErrorsOf(
        service.create(actor, PROPERTY, {
          name: 'X',
          from: '2026-02-30',
          to: '2026-03-10',
        }),
      ),
    ).toEqual({ from: ['Enter the start date.'] });
    expect(
      await fieldErrorsOf(
        service.create(actor, PROPERTY, {
          name: 'X',
          from: '2026-03-10',
          to: '2026-03-01',
        }),
      ),
    ).toEqual({
      to: ['The end date must be on or after the start date.'],
    });
    expect(repository.lockProperty).not.toHaveBeenCalled();
  });

  it("answers 404 for a season that isn't there", async () => {
    const { service, repository } = setup();
    repository.find.mockResolvedValue(null);
    await expect(
      service.delete(actor, PROPERTY, 'missing'),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(repository.delete).not.toHaveBeenCalled();
  });
});
