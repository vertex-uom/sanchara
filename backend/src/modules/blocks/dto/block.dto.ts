import { ArrayMaxSize, ArrayNotEmpty, IsArray, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { IsDateOnly } from '../../../common/dates.js';
import { Trim } from '../../../common/trim.js';
import { BlockReason } from '../../../generated/prisma/enums.js';

// Rules run from the bottom up; the first failure is the message shown.
export class CreateBlockDto {
  @ArrayMaxSize(500, { message: 'Select at most 500 units.' })
  @IsString({ each: true, message: 'Select at least one unit.' })
  @ArrayNotEmpty({ message: 'Select at least one unit.' })
  @IsArray({ message: 'Select at least one unit.' })
  unitIds: string[];

  @IsDateOnly({ message: 'Choose a start date.' })
  startDate: string;

  // The last blocked day (included).
  @IsDateOnly({ message: 'Choose an end date.' })
  endDate: string;

  @IsIn(Object.values(BlockReason), { message: 'Choose a reason.' })
  reason: BlockReason;

  @Trim()
  @MaxLength(200, { message: 'Keep the note to 200 characters.' })
  @IsString({ message: 'Enter the note as text.' })
  @IsOptional()
  note?: string | null;
}

// Filters in the URL: ?unitId=...&from=...&to=... (each is optional).
export class ListBlocksQuery {
  @IsString({ message: 'Choose one unit.' })
  @IsOptional()
  unitId?: string;

  @IsDateOnly({ message: 'Use a date like 2027-01-31.' })
  @IsOptional()
  from?: string;

  @IsDateOnly({ message: 'Use a date like 2027-01-31.' })
  @IsOptional()
  to?: string;
}

export type BlockResponse = {
  id: string;
  unitId: string;
  unitName: string;
  startDate: string;
  endDate: string;
  reason: BlockReason;
  note?: string;
  createdAt: string;
};

export type BlockConflictResponse = {
  id: string;
  kind: 'block';
  unitId: string;
  unitName: string;
  status: 'blocked';
  from: string;
  to: string;
};
