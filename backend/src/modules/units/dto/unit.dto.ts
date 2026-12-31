import { IsBoolean, IsInt, IsNotEmpty, IsString, Max, MaxLength, Min } from 'class-validator';
import { Trim } from '../../../common/trim.js';

const GUESTS_MESSAGE = 'Enter a whole number from 1 to 20.';

// Rules run from the bottom up; the first failure is the message shown.
export class UnitInputDto {
  @Trim()
  @MaxLength(50, { message: 'Keep the name to 50 characters.' })
  @IsNotEmpty({ message: 'Enter a unit name.' })
  @IsString({ message: 'Enter a unit name.' })
  name: string;

  @IsString({ message: 'Choose a room type.' })
  roomTypeId: string;

  @Max(20, { message: GUESTS_MESSAGE })
  @Min(1, { message: GUESTS_MESSAGE })
  @IsInt({ message: GUESTS_MESSAGE })
  maxGuests: number;

  @IsBoolean({ message: 'Choose active or inactive.' })
  isActive: boolean;
}

export type UnitResponse = {
  id: string;
  name: string;
  roomTypeId: string;
  maxGuests: number;
  isActive: boolean;
  photoUrl?: string;
  hasFutureReservations: boolean;
};
