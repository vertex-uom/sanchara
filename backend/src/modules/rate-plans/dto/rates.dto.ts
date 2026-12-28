import { Transform } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

// Same limits as the Back Office (frontend/src/features/rates/config.ts).
// maxAmount is in major units (rupees or dollars) per night.
export const RATE_LIMITS = {
  planName: 40,
  planDescription: 120,
  maxPlans: 10,
  maxAmount: 10_000_000,
  maxRoomTypes: 50,
} as const;

export const RESIDENCIES = ['resident', 'non-resident'] as const;
export type ResidencyName = (typeof RESIDENCIES)[number];

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CreateRatePlanDto {
  @Transform(trim)
  @IsString({ message: 'Enter the rate plan name.' })
  @Length(1, RATE_LIMITS.planName, {
    message: `Enter the rate plan name (up to ${RATE_LIMITS.planName} characters).`,
  })
  name: string;

  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(RATE_LIMITS.planDescription, {
    message: `Use ${RATE_LIMITS.planDescription} characters or fewer.`,
  })
  description?: string;

  // Start from another plan's prices (e.g. Bed & Breakfast from Standard).
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsUUID('all', { message: 'Choose a rate plan to copy from.' })
  copyFrom?: string | null;
}

// GET /rates: which grid to show. No plan or an unknown plan shows the first.
export class RatesQueryDto {
  @IsOptional()
  @IsUUID('all', { message: 'Choose a rate plan.' })
  planId?: string;

  @IsIn(RESIDENCIES, { message: 'Choose resident or non-resident.' })
  residency: ResidencyName;
}

// PUT /rates. amounts: room type key -> column ("base" or a season id) ->
// minor units, or null to clear. Cells not sent are left as they are. The
// service checks the keys and amounts (class-validator can't type a record).
export class SaveRatesDto {
  @IsUUID('all', { message: 'Choose a rate plan.' })
  planId: string;

  @IsIn(RESIDENCIES, { message: 'Choose resident or non-resident.' })
  residency: ResidencyName;

  // The version the page was loaded at; a different current version is 409 STALE.
  @IsInt()
  @Min(1)
  version: number;

  @IsObject({ message: 'Send the rates to save.' })
  amounts: Record<string, Record<string, number | null>>;
}
