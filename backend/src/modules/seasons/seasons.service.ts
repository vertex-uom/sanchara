import { HttpStatus, Injectable } from '@nestjs/common';
import { AppException } from '../../common/errors/app-exception.js';
import { isUniqueViolation, type Db } from '../../common/prisma/db.js';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import { DAY_MS, isoDay } from '../../common/time/sri-lanka-time.js';
import type { Season } from '../../generated/prisma/client.js';
import {
  auditChanges,
  auditDate,
  auditDetails,
  auditText,
  type AuditField,
} from '../audit/audit-details.js';
import { AuditService } from '../audit/audit.service.js';
import { PropertiesService } from '../properties/properties.service.js';
import type { SignedInStaff } from '../staff/staff.service.js';
import { SEASON_LIMITS, type SeasonDto } from './dto/season.dto.js';
import { SeasonsRepository, type SeasonData } from './seasons.repository.js';

// What the API returns; matches the frontend's Season (features/rates/types.ts).
export type SeasonView = { id: string; name: string; from: string; to: string };

const toDateString = isoDay;

export const toSeasonView = (season: Season): SeasonView => ({
  id: season.id,
  name: season.name,
  from: toDateString(season.startsOn),
  to: toDateString(season.endsOn),
});

// "2026-02-30" passes the DTO's pattern but isn't a real date; null then.
function parseDate(value: string): Date | null {
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(date.getTime()) || toDateString(date) !== value
    ? null
    : date;
}

const notFound = () =>
  new AppException(
    HttpStatus.NOT_FOUND,
    'NOT_FOUND',
    'That season no longer exists.',
  );
const invalid = (field: string, message: string) =>
  new AppException(
    HttpStatus.BAD_REQUEST,
    'VALIDATION_FAILED',
    'Some fields are invalid.',
    { [field]: [message] },
  );
const nameTaken = () =>
  invalid('name', 'A season with this name already exists.');

const SEASON_FIELDS: AuditField<Season>[] = [
  { label: 'Name', read: (season) => auditText(season.name) },
  { label: 'From', read: (season) => auditDate(season.startsOn) },
  { label: 'To', read: (season) => auditDate(season.endsOn) },
];

// Seasons of one property (Rates & Seasons). Owner and Manager only; the
// controller's guard checks the role, this service checks the property.
@Injectable()
export class SeasonsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly repository: SeasonsRepository,
    private readonly properties: PropertiesService,
    private readonly audit: AuditService,
  ) {}

  async list(actor: SignedInStaff, propertyId: string): Promise<SeasonView[]> {
    await this.properties.requireForCompany(propertyId, actor.company.id);
    return (
      await this.repository.listForProperty(actor.company.id, propertyId)
    ).map(toSeasonView);
  }

  // For Rates: the property's seasons, earliest first. The caller has already
  // checked the property belongs to the company.
  seasonsOf(companyId: string, propertyId: string, db?: Db) {
    return this.repository.listForProperty(companyId, propertyId, db);
  }

  async create(
    actor: SignedInStaff,
    propertyId: string,
    input: SeasonDto,
  ): Promise<SeasonView> {
    await this.properties.requireForCompany(propertyId, actor.company.id);
    const data = this.toData(input);
    try {
      const created = await this.prisma.$transaction(async (tx) => {
        await this.repository.lockProperty(propertyId, tx);
        await this.assertFree(propertyId, data, null, tx);
        const season = await this.repository.create(
          actor.company.id,
          propertyId,
          data,
          tx,
        );
        await this.record(
          actor,
          propertyId,
          'season.created',
          season,
          null,
          season,
          tx,
        );
        return season;
      });
      return toSeasonView(created);
    } catch (error) {
      throw isUniqueViolation(error) ? nameTaken() : error;
    }
  }

  async update(
    actor: SignedInStaff,
    propertyId: string,
    seasonId: string,
    input: SeasonDto,
  ): Promise<SeasonView> {
    await this.properties.requireForCompany(propertyId, actor.company.id);
    const data = this.toData(input);
    try {
      const updated = await this.prisma.$transaction(async (tx) => {
        await this.repository.lockProperty(propertyId, tx);
        const current = await this.repository.find(
          actor.company.id,
          propertyId,
          seasonId,
          tx,
        );
        if (!current) throw notFound();
        await this.assertFree(propertyId, data, seasonId, tx);
        const season = await this.repository.update(seasonId, data, tx);
        await this.record(
          actor,
          propertyId,
          'season.updated',
          season,
          current,
          season,
          tx,
        );
        return season;
      });
      return toSeasonView(updated);
    } catch (error) {
      throw isUniqueViolation(error) ? nameTaken() : error;
    }
  }

  // The dates fall back to the base rate. The season's prices (rate_cards) go
  // with it: the database cascades the delete in this same transaction.
  async delete(
    actor: SignedInStaff,
    propertyId: string,
    seasonId: string,
  ): Promise<void> {
    await this.properties.requireForCompany(propertyId, actor.company.id);
    await this.prisma.$transaction(async (tx) => {
      await this.repository.lockProperty(propertyId, tx);
      const current = await this.repository.find(
        actor.company.id,
        propertyId,
        seasonId,
        tx,
      );
      if (!current) throw notFound();
      await this.repository.delete(seasonId, tx);
      await this.record(
        actor,
        propertyId,
        'season.deleted',
        current,
        current,
        null,
        tx,
      );
    });
  }

  // Checks that need no database: real dates, order and length.
  private toData(input: SeasonDto): SeasonData {
    const startsOn = parseDate(input.from);
    if (!startsOn) throw invalid('from', 'Enter the start date.');
    const endsOn = parseDate(input.to);
    if (!endsOn) throw invalid('to', 'Enter the end date.');
    const days = (endsOn.getTime() - startsOn.getTime()) / DAY_MS + 1;
    if (days < 1)
      throw invalid('to', 'The end date must be on or after the start date.');
    if (days > SEASON_LIMITS.maxDays)
      throw invalid('to', 'A season can be at most a year long.');
    return { name: input.name, startsOn, endsOn };
  }

  // Checks against the property's other seasons. Run inside the locked transaction.
  private async assertFree(
    propertyId: string,
    data: SeasonData,
    exceptId: string | null,
    tx: Parameters<SeasonsRepository['lockProperty']>[1],
  ) {
    if (await this.repository.findByName(propertyId, data.name, exceptId, tx))
      throw nameTaken();
    const clash = await this.repository.findOverlapping(
      propertyId,
      data.startsOn,
      data.endsOn,
      exceptId,
      tx,
    );
    if (clash)
      throw invalid(
        'from',
        `These dates overlap ${clash.name}. Seasons can't overlap.`,
      );
  }

  private record(
    actor: SignedInStaff,
    propertyId: string,
    action: string,
    season: Season,
    before: Season | null,
    after: Season | null,
    tx: Parameters<AuditService['record']>[1],
  ) {
    return this.audit.record(
      {
        actor: { type: 'STAFF', id: actor.id },
        action,
        entity: { type: 'season', id: season.id },
        companyId: actor.company.id,
        details: auditDetails({
          actorRole: actor.role,
          propertyId,
          record: `Season "${season.name}"`,
          changes: auditChanges(SEASON_FIELDS, before, after),
        }),
      },
      tx,
    );
  }
}
