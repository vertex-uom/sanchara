import { Injectable } from '@nestjs/common';
import { addDays, todayInColombo } from '../../common/dates.js';
import { validationFailed } from '../../common/errors/api-exception.js';
import { BlocksService } from '../blocks/blocks.service.js';
import { RoomTypesService } from '../room-types/room-types.service.js';
import { UnitsService } from '../units/units.service.js';
import type { AvailabilityQuery, AvailabilityResponse, UnitAvailability } from './dto/availability.dto.js';

// "Room 2" before "Room 10".
const byName = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

@Injectable()
export class AvailabilityService {
  constructor(
    private readonly roomTypes: RoomTypesService,
    private readonly units: UnitsService,
    private readonly blocks: BlocksService,
  ) {}

  // Works out each active unit's status for the chosen stay.
  async search(propertySlug: string, params: AvailabilityQuery): Promise<AvailabilityResponse> {
    const { arrival, departure, guests, roomTypeId } = params;
    const roomTypes = await this.roomTypes.list(propertySlug);

    const fieldErrors: Record<string, string> = {};
    if (arrival < todayInColombo()) fieldErrors['arrival'] = "Arrival can't be in the past.";
    if (departure <= arrival) fieldErrors['departure'] = 'Departure must be after arrival.';
    if (roomTypeId !== 'all' && !roomTypes.some((type) => type.id === roomTypeId)) fieldErrors['roomTypeId'] = 'Choose a room type.';
    if (Object.keys(fieldErrors).length > 0) throw validationFailed(fieldErrors);

    const [units, unavailable] = await Promise.all([
      this.units.list(propertySlug),
      // The last night is the day before departure.
      this.blocks.findUnavailable(propertySlug, arrival, addDays(departure, -1)),
    ]);

    const typeOrder = new Map(roomTypes.map((type, index) => [type.id, index]));
    const results = units
      .filter((unit) => unit.isActive && (roomTypeId === 'all' || unit.roomTypeId === roomTypeId))
      .toSorted((a, b) => typeOrder.get(a.roomTypeId)! - typeOrder.get(b.roomTypeId)! || byName.compare(a.name, b.name))
      .map(({ id, name, roomTypeId: typeId, maxGuests, photoUrl }): UnitAvailability => {
        const unit = { id, name, roomTypeId: typeId, maxGuests, ...(photoUrl ? { photoUrl } : {}) };
        // The first rule that applies wins.
        const block = unavailable.find((item) => item.unitId === id);
        if (block) return { unit, status: 'blocked', blockReason: block.reason };
        if (guests > maxGuests) return { unit, status: 'capacity_too_small', requestedGuests: guests };
        return { unit, status: 'available' };
      });

    return { params, roomTypes: roomTypes.map(({ id, name }) => ({ id, name })), units: results };
  }
}
