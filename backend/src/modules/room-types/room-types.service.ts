import { Injectable } from '@nestjs/common';
import { isUUID } from 'class-validator';
import { notFound, validationFailed } from '../../common/errors/api-exception.js';
import { isUniqueViolation } from '../../common/errors/prisma-errors.js';
import type { RoomType } from '../../generated/prisma/client.js';
import { PropertiesService } from '../properties/properties.service.js';
import type { RoomTypeInputDto, RoomTypeResponse } from './dto/room-type.dto.js';
import { RoomTypesRepository } from './room-types.repository.js';

function toResponse({ id, name, description }: RoomType): RoomTypeResponse {
  return { id, name, ...(description ? { description } : {}) };
}

@Injectable()
export class RoomTypesService {
  constructor(
    private readonly properties: PropertiesService,
    private readonly roomTypes: RoomTypesRepository,
  ) {}

  async list(propertySlug: string): Promise<RoomTypeResponse[]> {
    const propertyId = await this.properties.requireOwnId(propertySlug);
    return (await this.roomTypes.list(propertyId)).map(toResponse);
  }

  async create(propertySlug: string, input: RoomTypeInputDto): Promise<RoomTypeResponse> {
    const propertyId = await this.properties.requireOwnId(propertySlug);
    return this.save(() => this.roomTypes.create(propertyId, { name: input.name, description: input.description || null }));
  }

  async update(propertySlug: string, id: string, input: RoomTypeInputDto): Promise<RoomTypeResponse> {
    const propertyId = await this.properties.requireOwnId(propertySlug);
    if (!(await this.belongsTo(propertyId, id))) throw notFound('room_type_not_found', "This room type doesn't exist.");
    return this.save(() => this.roomTypes.update(propertyId, id, { name: input.name, description: input.description || null }));
  }

  // For other modules: is this a room type of this property?
  async belongsTo(propertyId: string, id: string): Promise<boolean> {
    return isUUID(id) && (await this.roomTypes.find(propertyId, id)) !== null;
  }

  // The database's unique index decides whether a name is taken, so two people
  // saving at the same moment can't both win.
  private async save(write: () => Promise<RoomType>): Promise<RoomTypeResponse> {
    try {
      return toResponse(await write());
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw validationFailed({ name: 'This property already has a room type with this name.' });
      }
      throw error;
    }
  }
}
