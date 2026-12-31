import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { Trim } from '../../../common/trim.js';

// Rules run from the bottom up; the first failure is the message shown.
export class RoomTypeInputDto {
  @Trim()
  @MaxLength(50, { message: 'Keep the name to 50 characters.' })
  @IsNotEmpty({ message: 'Enter a room type name.' })
  @IsString({ message: 'Enter a room type name.' })
  name: string;

  // Empty or missing means no description.
  @Trim()
  @MaxLength(120, { message: 'Keep the description to 120 characters.' })
  @IsString({ message: 'Enter the description as text.' })
  @IsOptional()
  description?: string | null;
}

export type RoomTypeResponse = { id: string; name: string; description?: string };
