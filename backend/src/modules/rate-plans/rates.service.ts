import { HttpStatus, Injectable } from '@nestjs/common';
import { AppException } from '../../common/errors/app-exception.js';
import { MINOR_UNITS } from '../../common/money.js';
import { isUniqueViolation, type Db } from '../../common/prisma/db.js';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import type { RatePlan, Residency } from '../../generated/prisma/client.js';
import {
  auditDetails,
  auditMoney,
  auditText,
  type AuditChange,
} from '../audit/audit-details.js';
import { AuditService } from '../audit/audit.service.js';
import { PropertiesService } from '../properties/properties.service.js';
import { SeasonsService } from '../seasons/seasons.service.js';
import type { SignedInStaff } from '../staff/staff.service.js';
import {
  RATE_LIMITS,
  type CreateRatePlanDto,
  type RatesQueryDto,
  type ResidencyName,
  type SaveRatesDto,
} from './dto/rates.dto.js';
import { RatesRepository, type CardKey } from './rates.repository.js';

// What the API returns; matches the frontend's RatePlan (features/rates/types.ts).
export type RatePlanView = { id: string; name: string; description: string };

// One grid: room type key -> column ("base" or a season id) -> minor units.
// A missing cell has no price (a season cell then uses the base rate).
export type RatesView = {
  planId: string;
  residency: ResidencyName;
  currency: 'LKR' | 'USD';
  version: number;
  plans: RatePlanView[];
  amounts: Record<string, Record<string, number>>;
};

const RESIDENCY: Record<
  ResidencyName,
  { db: Residency; currency: 'LKR' | 'USD'; label: string }
> = {
  resident: { db: 'RESIDENT', currency: 'LKR', label: 'Resident (LKR)' },
  'non-resident': {
    db: 'NON_RESIDENT',
    currency: 'USD',
    label: 'Non-resident (USD)',
  },
};

// Every property starts with this plan, so the Rates page always has one to show.
const DEFAULT_PLAN = { name: 'Standard rate', description: 'Room only.' };

const ROOM_TYPE_KEY = /^[a-z0-9_-]{1,64}$/;

const toPlanView = ({ id, name, description }: RatePlan): RatePlanView => ({
  id,
  name,
  description,
});

const invalid = (fieldErrors: Record<string, string[]>) =>
  new AppException(
    HttpStatus.BAD_REQUEST,
    'VALIDATION_FAILED',
    'Some fields are invalid.',
    fieldErrors,
  );
const planNotFound = () =>
  new AppException(
    HttpStatus.NOT_FOUND,
    'NOT_FOUND',
    'That rate plan no longer exists.',
  );
const stale = () =>
  new AppException(
    HttpStatus.CONFLICT,
    'STALE',
    'Rates were changed somewhere else. Reload to see the latest version.',
  );
const nameTaken = () =>
  invalid({ name: ['A rate plan with this name already exists.'] });

// Rate plans and the rate grid of one property (Rates & Seasons). Owner and
// Manager only; the controller's guard checks the role, this service the property.
@Injectable()
export class RatesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly repository: RatesRepository,
    private readonly properties: PropertiesService,
    private readonly seasons: SeasonsService,
    private readonly audit: AuditService,
  ) {}

  async listPlans(
    actor: SignedInStaff,
    propertyId: string,
  ): Promise<RatePlanView[]> {
    await this.properties.requireForCompany(propertyId, actor.company.id);
    const { plans } = await this.prisma.$transaction((tx) =>
      this.ensureStarted(actor.company.id, propertyId, tx),
    );
    return plans.map(toPlanView);
  }

  async view(
    actor: SignedInStaff,
    propertyId: string,
    query: RatesQueryDto,
  ): Promise<RatesView> {
    await this.properties.requireForCompany(propertyId, actor.company.id);
    const residency = RESIDENCY[query.residency];
    return this.prisma.$transaction(async (tx) => {
      const { plans, version } = await this.ensureStarted(
        actor.company.id,
        propertyId,
        tx,
      );
      const plan = plans.find((item) => item.id === query.planId) ?? plans[0];
      const amounts: RatesView['amounts'] = {};
      for (const card of await this.repository.cardsOf(
        plan.id,
        residency.db,
        tx,
      )) {
        (amounts[card.roomTypeKey] ??= {})[card.columnKey] = card.amountMinor;
      }
      return {
        planId: plan.id,
        residency: query.residency,
        currency: residency.currency,
        version,
        plans: plans.map(toPlanView),
        amounts,
      };
    });
  }

  async createPlan(
    actor: SignedInStaff,
    propertyId: string,
    input: CreateRatePlanDto,
  ): Promise<RatePlanView> {
    await this.properties.requireForCompany(propertyId, actor.company.id);
    const data = { name: input.name, description: input.description ?? '' };
    try {
      const plan = await this.prisma.$transaction(async (tx) => {
        const { plans, version } = await this.ensureStarted(
          actor.company.id,
          propertyId,
          tx,
        );
        if (plans.length >= RATE_LIMITS.maxPlans) {
          throw new AppException(
            HttpStatus.CONFLICT,
            'LIMIT',
            `A property can have at most ${RATE_LIMITS.maxPlans} rate plans.`,
          );
        }
        if (await this.repository.findPlanByName(propertyId, data.name, tx))
          throw nameTaken();
        const source = input.copyFrom
          ? plans.find((item) => item.id === input.copyFrom)
          : null;
        if (input.copyFrom && !source)
          throw invalid({ copyFrom: ['Choose a rate plan to copy from.'] });

        const created = await this.repository.createPlan(
          actor.company.id,
          propertyId,
          data,
          tx,
        );
        if (source) await this.repository.copyCards(source.id, created.id, tx);
        await this.repository.bumpVersion(propertyId, version, tx);
        const changes: AuditChange[] = [
          { field: 'Name', before: null, after: auditText(created.name) },
          ...(created.description
            ? [
                {
                  field: 'Description',
                  before: null,
                  after: auditText(created.description),
                },
              ]
            : []),
          ...(source
            ? [
                {
                  field: 'Copied from',
                  before: null,
                  after: auditText(source.name),
                },
              ]
            : []),
        ];
        await this.record(
          actor,
          propertyId,
          'rate_plan.created',
          created,
          `Rate plan "${created.name}"`,
          changes,
          tx,
        );
        return created;
      });
      return toPlanView(plan);
    } catch (error) {
      throw isUniqueViolation(error) ? nameTaken() : error;
    }
  }

  // Saves the cells sent; others stay. Returns the new version.
  async save(
    actor: SignedInStaff,
    propertyId: string,
    input: SaveRatesDto,
  ): Promise<{ version: number }> {
    await this.properties.requireForCompany(propertyId, actor.company.id);
    const residency = RESIDENCY[input.residency];
    return this.prisma.$transaction(async (tx) => {
      await this.repository.lockProperty(propertyId, tx);
      const plan = await this.repository.findPlan(
        actor.company.id,
        propertyId,
        input.planId,
        tx,
      );
      if (!plan) throw planNotFound();
      const book = await this.repository.findBook(propertyId, tx);
      if (!book || book.version !== input.version) throw stale();

      const seasons = await this.seasons.seasonsOf(
        actor.company.id,
        propertyId,
        tx,
      );
      const seasonNames = new Map(
        seasons.map((season) => [season.id, season.name]),
      );
      const cells = this.parseCells(
        input.amounts,
        seasonNames,
        residency.currency,
      );

      const current = new Map(
        (await this.repository.cardsOf(plan.id, residency.db, tx)).map(
          (card) => [`${card.roomTypeKey}:${card.columnKey}`, card.amountMinor],
        ),
      );
      const scope = {
        companyId: actor.company.id,
        propertyId,
        ratePlanId: plan.id,
        residency: residency.db,
      };
      const changes: AuditChange[] = [];
      for (const { key, amountMinor } of cells) {
        const before =
          current.get(`${key.roomTypeKey}:${key.columnKey}`) ?? null;
        if (before === amountMinor) continue;
        if (amountMinor === null)
          await this.repository.deleteCard(plan.id, residency.db, key, tx);
        else await this.repository.upsertCard(scope, key, amountMinor, tx);
        const column = key.seasonId
          ? seasonNames.get(key.seasonId)!
          : 'Base rate';
        changes.push({
          field: `${key.roomTypeKey} · ${column}`,
          before: auditMoney(before, residency.currency),
          after: auditMoney(amountMinor, residency.currency),
        });
      }
      // Nothing changed: no new version, nothing to audit.
      if (!changes.length) return { version: book.version };

      if (!(await this.repository.bumpVersion(propertyId, book.version, tx)))
        throw stale();
      await this.record(
        actor,
        propertyId,
        'rates.updated',
        plan,
        `Rates: ${plan.name}, ${residency.label}`,
        changes,
        tx,
      );
      return { version: book.version + 1 };
    });
  }

  // Makes the rate book and the default plan on first use. Inside a transaction.
  private async ensureStarted(companyId: string, propertyId: string, tx: Db) {
    await this.repository.lockProperty(propertyId, tx);
    const book =
      (await this.repository.findBook(propertyId, tx)) ??
      (await this.repository.createBook(companyId, propertyId, tx));
    let plans = await this.repository.listPlans(companyId, propertyId, tx);
    if (!plans.length)
      plans = [
        await this.repository.createPlan(
          companyId,
          propertyId,
          DEFAULT_PLAN,
          tx,
        ),
      ];
    return { plans, version: book.version };
  }

  // Checks every key and amount; errors are keyed like the form's cells ("rate:deluxe:base").
  private parseCells(
    amounts: SaveRatesDto['amounts'],
    seasonNames: Map<string, string>,
    currency: 'LKR' | 'USD',
  ) {
    const roomTypes = Object.entries(amounts);
    if (roomTypes.length > RATE_LIMITS.maxRoomTypes)
      throw invalid({ amounts: ['Too many room types in one save.'] });
    const errors: Record<string, string[]> = {};
    const cells: { key: CardKey; amountMinor: number | null }[] = [];
    for (const [roomTypeKey, columns] of roomTypes) {
      if (
        !ROOM_TYPE_KEY.test(roomTypeKey) ||
        typeof columns !== 'object' ||
        columns === null ||
        Array.isArray(columns)
      ) {
        errors[`rate:${roomTypeKey}`] = ['Unknown room type.'];
        continue;
      }
      for (const [columnKey, value] of Object.entries(columns)) {
        const field = `rate:${roomTypeKey}:${columnKey}`;
        if (columnKey !== 'base' && !seasonNames.has(columnKey)) {
          errors[field] = ['That season no longer exists. Reload the page.'];
          continue;
        }
        const message = this.amountError(value, columnKey, currency);
        if (message) {
          errors[field] = [message];
          continue;
        }
        cells.push({
          key: {
            roomTypeKey,
            columnKey,
            seasonId: columnKey === 'base' ? null : columnKey,
          },
          amountMinor: value,
        });
      }
    }
    if (Object.keys(errors).length) throw invalid(errors);
    return cells;
  }

  // Same rules as the form: base rates are required, amounts positive, LKR in whole rupees.
  private amountError(
    value: unknown,
    columnKey: string,
    currency: 'LKR' | 'USD',
  ): string | null {
    if (value === null)
      return columnKey === 'base' ? 'Enter the base rate.' : null;
    const wrong =
      currency === 'LKR'
        ? 'Enter a whole amount in rupees.'
        : 'Enter an amount, like 120 or 120.50.';
    if (
      typeof value !== 'number' ||
      !Number.isInteger(value) ||
      value <= 0 ||
      value > RATE_LIMITS.maxAmount * MINOR_UNITS
    )
      return wrong;
    // Rupees are whole; dollars may have cents.
    if (currency === 'LKR' && value % MINOR_UNITS !== 0) return wrong;
    return null;
  }

  private record(
    actor: SignedInStaff,
    propertyId: string,
    action: string,
    plan: RatePlan,
    record: string,
    changes: AuditChange[],
    tx: Db,
  ) {
    return this.audit.record(
      {
        actor: { type: 'STAFF', id: actor.id },
        action,
        entity: { type: 'rate_plan', id: plan.id },
        companyId: actor.company.id,
        details: auditDetails({
          actorRole: actor.role,
          propertyId,
          record,
          changes,
        }),
      },
      tx,
    );
  }
}
