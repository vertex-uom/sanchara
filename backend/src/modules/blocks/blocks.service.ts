import { HttpStatus, Injectable } from '@nestjs/common';
import { isUUID } from 'class-validator';
import { fromDbDate, toDbDate } from '../../common/dates.js';
import { ApiException, notFound, validationFailed } from '../../common/errors/api-exception.js';
import { isForeignKeyViolation, isOverlapViolation } from '../../common/errors/prisma-errors.js';
import { PropertiesService } from '../properties/properties.service.js';
import { UnitsService } from '../units/units.service.js';
import { BlocksRepository, type BlockRow } from './blocks.repository.js';
import type { BlockConflictResponse, BlockResponse, CreateBlockDto, ListBlocksQuery } from './dto/block.dto.js';

const UNKNOWN_UNIT = "One of these units doesn't exist. Select again.";

function toResponse(row: BlockRow): BlockResponse {
  return {
    id: row.id,
    unitId: row.roomId,
    unitName: row.room.name,
    startDate: fromDbDate(row.startDate),
    endDate: fromDbDate(row.endDate),
    // The database requires a reason on every block; only later types may lack one.
    reason: row.reason ?? 'other',
    ...(row.notes ? { note: row.notes } : {}),
    createdAt: row.createdAt.toISOString(),
  };
}

function toConflict(row: BlockRow): BlockConflictResponse {
  return {
    id: row.id,
    kind: 'block',
    unitId: row.roomId,
    unitName: row.room.name,
    status: 'blocked',
    from: fromDbDate(row.startDate),
    to: fromDbDate(row.endDate),
  };
}

@Injectable()
export class BlocksService {
  constructor(
    private readonly properties: PropertiesService,
    private readonly units: UnitsService,
    private readonly blocks: BlocksRepository,
  ) {}

  async list(propertySlug: string, { unitId, from, to }: ListBlocksQuery): Promise<BlockResponse[]> {
    const propertyId = await this.properties.requireOwnId(propertySlug);
    if (from && to && to < from) throw validationFailed({ to: "The end date can't be before the start date." });
    if (unitId !== undefined && !(await this.units.belongsTo(propertyId, unitId))) {
      throw notFound('unit_not_found', "This unit doesn't exist.");
    }
    const rows = await this.blocks.findOverlapping(propertyId, { from, to }, unitId === undefined ? undefined : [unitId]);
    return rows.filter((row) => row.type === 'block').map(toResponse);
  }

  async get(propertySlug: string, id: string): Promise<BlockResponse> {
    const propertyId = await this.properties.requireOwnId(propertySlug);
    const block = isUUID(id) ? await this.blocks.findBlock(propertyId, id) : null;
    if (!block) throw notFound('block_not_found', "This block doesn't exist or was removed.");
    return toResponse(block);
  }

  // What already covers these units on these dates. Saves nothing.
  async findConflicts(propertySlug: string, input: CreateBlockDto): Promise<BlockConflictResponse[]> {
    const { propertyId, unitIds } = await this.check(propertySlug, input);
    return this.conflictsOn(propertyId, unitIds, input);
  }

  async create(propertySlug: string, input: CreateBlockDto): Promise<BlockResponse[]> {
    const { propertyId, unitIds } = await this.check(propertySlug, input);
    const [conflict] = await this.conflictsOn(propertyId, unitIds, input);
    if (conflict) {
      const message = `${conflict.unitName} is already unavailable from ${conflict.from} to ${conflict.to}. Choose other dates or units.`;
      throw new ApiException(HttpStatus.CONFLICT, 'block_conflict', message);
    }

    try {
      const created = await this.blocks.createBlocks(unitIds, {
        startDate: toDbDate(input.startDate),
        endDate: toDbDate(input.endDate),
        reason: input.reason,
        notes: input.note || null,
      });
      // Same order as the units in the request.
      return created.toSorted((a, b) => unitIds.indexOf(a.roomId) - unitIds.indexOf(b.roomId)).map(toResponse);
    } catch (error) {
      // A unit was deleted after the check above.
      if (isForeignKeyViolation(error)) throw validationFailed({ unitIds: UNKNOWN_UNIT });
      if (!isOverlapViolation(error)) throw error;
      // Someone else saved overlapping dates after the check above.
      const [taken] = await this.conflictsOn(propertyId, unitIds, input);
      const message = `${taken?.unitName ?? 'A unit'} was just taken by someone else. Review the conflicts and try again.`;
      throw new ApiException(HttpStatus.CONFLICT, 'unit_taken', message);
    }
  }

  async delete(propertySlug: string, id: string): Promise<void> {
    const propertyId = await this.properties.requireOwnId(propertySlug);
    if (!isUUID(id) || !(await this.blocks.deleteBlock(propertyId, id))) {
      throw notFound('block_not_found', 'This block was already removed.');
    }
  }

  // For availability: everything covering any of these days (both included), earliest first.
  async findUnavailable(propertySlug: string, from: string, to: string) {
    const propertyId = await this.properties.requireOwnId(propertySlug);
    const rows = await this.blocks.findOverlapping(propertyId, { from, to });
    return rows.map((row) => ({ unitId: row.roomId, reason: row.reason ?? ('other' as const) }));
  }

  private async conflictsOn(propertyId: string, unitIds: string[], { startDate, endDate }: CreateBlockDto) {
    return (await this.blocks.findOverlapping(propertyId, { from: startDate, to: endDate }, unitIds)).map(toConflict);
  }

  // The rules that need more than one field or the database.
  private async check(propertySlug: string, input: CreateBlockDto) {
    const propertyId = await this.properties.requireOwnId(propertySlug);
    if (input.endDate < input.startDate) throw validationFailed({ endDate: "End date can't be before the start date." });
    const unitIds = [...new Set(input.unitIds)];
    const known = new Set((await this.units.list(propertySlug)).map((unit) => unit.id));
    if (!unitIds.every((id) => known.has(id))) throw validationFailed({ unitIds: UNKNOWN_UNIT });
    return { propertyId, unitIds };
  }
}
