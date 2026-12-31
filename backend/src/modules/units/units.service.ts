import { HttpStatus, Injectable } from '@nestjs/common';
import { isUUID } from 'class-validator';
import { ApiException, notFound, validationFailed } from '../../common/errors/api-exception.js';
import { isForeignKeyViolation, isMissingRow, isUniqueViolation } from '../../common/errors/prisma-errors.js';
import type { Room } from '../../generated/prisma/client.js';
import { PropertiesService } from '../properties/properties.service.js';
import { RoomTypesService } from '../room-types/room-types.service.js';
import type { UnitInputDto, UnitResponse } from './dto/unit.dto.js';
import { UnitsRepository } from './units.repository.js';

function toResponse({ id, name, roomTypeId, maxGuests, isActive, photoUrl }: Room): UnitResponse {
  return {
    id,
    name,
    roomTypeId,
    maxGuests,
    isActive,
    ...(photoUrl ? { photoUrl } : {}),
    // There are no reservations yet. When there are, work this out here and
    // refuse to deactivate such a unit (409 unit_has_reservations in the contract).
    hasFutureReservations: false,
  };
}

const unitNotFound = () => notFound('unit_not_found', "This unit doesn't exist.");

@Injectable()
export class UnitsService {
  constructor(
    private readonly properties: PropertiesService,
    private readonly roomTypes: RoomTypesService,
    private readonly units: UnitsRepository,
  ) {}

  async list(propertySlug: string): Promise<UnitResponse[]> {
    const propertyId = await this.properties.requireOwnId(propertySlug);
    return (await this.units.list(propertyId)).map(toResponse);
  }

  async create(propertySlug: string, input: UnitInputDto): Promise<UnitResponse> {
    const propertyId = await this.properties.requireOwnId(propertySlug);
    await this.checkRoomType(propertyId, input.roomTypeId);
    return this.save(() => this.units.create(propertyId, input));
  }

  async update(propertySlug: string, id: string, input: UnitInputDto): Promise<UnitResponse> {
    const propertyId = await this.properties.requireOwnId(propertySlug);
    if (!(await this.belongsTo(propertyId, id))) throw unitNotFound();
    await this.checkRoomType(propertyId, input.roomTypeId);
    return this.save(() => this.units.update(propertyId, id, input));
  }

  // Also deletes the unit's date blocks.
  async delete(propertySlug: string, id: string): Promise<void> {
    const propertyId = await this.properties.requireOwnId(propertySlug);
    try {
      if (!isUUID(id) || !(await this.units.delete(propertyId, id))) throw unitNotFound();
    } catch (error) {
      if (!isForeignKeyViolation(error)) throw error;
      throw new ApiException(HttpStatus.CONFLICT, 'unit_in_use', "This unit has bookings, so it can't be deleted. Make it inactive instead.");
    }
  }

  // For other modules: is this a unit of this property?
  async belongsTo(propertyId: string, id: string): Promise<boolean> {
    return isUUID(id) && (await this.units.find(propertyId, id)) !== null;
  }

  private async checkRoomType(propertyId: string, roomTypeId: string) {
    if (!(await this.roomTypes.belongsTo(propertyId, roomTypeId))) throw validationFailed({ roomTypeId: 'Choose a room type.' });
  }

  // The database's unique index decides whether a name is taken, so two people
  // saving at the same moment can't both win.
  private async save(write: () => Promise<Room>): Promise<UnitResponse> {
    try {
      return toResponse(await write());
    } catch (error) {
      if (isUniqueViolation(error)) throw validationFailed({ name: 'Another unit in this property already has this name.' });
      // Deleted by someone else after the checks above.
      if (isForeignKeyViolation(error)) throw validationFailed({ roomTypeId: 'Choose a room type.' });
      if (isMissingRow(error)) throw unitNotFound();
      throw error;
    }
  }
}
