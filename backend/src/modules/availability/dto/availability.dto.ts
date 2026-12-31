import { Type } from 'class-transformer';
import { IsInt, IsString, Max, Min } from 'class-validator';
import { IsDateOnly } from '../../../common/dates.js';
import type { BlockReason } from '../../../generated/prisma/enums.js';

const GUESTS_MESSAGE = 'Choose from 1 to 20 guests.';

export class AvailabilityQuery {
  @IsDateOnly({ message: 'Choose an arrival date.' })
  arrival: string;

  // The check-out day: the room is free again that night.
  @IsDateOnly({ message: 'Choose a departure date.' })
  departure: string;

  @Type(() => Number)
  @Max(20, { message: GUESTS_MESSAGE })
  @Min(1, { message: GUESTS_MESSAGE })
  @IsInt({ message: GUESTS_MESSAGE })
  guests: number;

  // A room type id, or "all".
  @IsString({ message: 'Choose a room type.' })
  roomTypeId: string;
}

type Unit = { id: string; name: string; roomTypeId: string; maxGuests: number; photoUrl?: string };

// "booked" and "held" join this list when reservations exist.
export type UnitAvailability =
  | { unit: Unit; status: 'available' }
  | { unit: Unit; status: 'blocked'; blockReason: BlockReason }
  | { unit: Unit; status: 'capacity_too_small'; requestedGuests: number };

export type AvailabilityResponse = {
  params: AvailabilityQuery;
  roomTypes: { id: string; name: string }[];
  units: UnitAvailability[];
};
