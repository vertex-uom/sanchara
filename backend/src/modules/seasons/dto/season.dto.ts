import { Transform } from 'class-transformer';
import { IsString, Length, Matches } from 'class-validator';

// Same limits as the Back Office form (frontend/src/features/rates/config.ts).
export const SEASON_LIMITS = { name: 40, maxDays: 366 } as const;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

// Create and update send the same fields. Dates are "YYYY-MM-DD", both inclusive.
// Real-date, order, length, overlap and name checks happen in SeasonsService.
export class SeasonDto {
  @Transform(trim)
  @IsString({ message: 'Enter the season name.' })
  @Length(1, SEASON_LIMITS.name, {
    message: `Enter the season name (up to ${SEASON_LIMITS.name} characters).`,
  })
  name: string;

  @IsString({ message: 'Enter the start date.' })
  @Matches(ISO_DATE, { message: 'Enter the start date.' })
  from: string;

  @IsString({ message: 'Enter the end date.' })
  @Matches(ISO_DATE, { message: 'Enter the end date.' })
  to: string;
}
