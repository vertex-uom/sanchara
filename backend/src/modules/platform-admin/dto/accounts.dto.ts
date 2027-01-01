import { Transform, Type } from 'class-transformer';
import { IsDateString, IsIn, IsInt, IsOptional, IsString, Length, Matches, Max, MaxLength, Min } from 'class-validator';
import { MAX_PAID_MONTHS, MAX_TRIAL_DAYS } from '../../subscriptions/billing.rules.js';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const blankToUndefined = ({ value }: { value: unknown }) => (typeof value === 'string' && value.trim() === '' ? undefined : trim({ value }));

export const COMPANY_STATUS_FILTERS = ['all', 'active', 'pending-setup', 'suspended', 'suspended-by-admin', 'suspended-non-payment'] as const;
export type CompanyStatusFilter = (typeof COMPANY_STATUS_FILTERS)[number];

export class ListCompaniesQueryDto {
  @Transform(blankToUndefined)
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @IsOptional()
  @IsIn(COMPANY_STATUS_FILTERS, { message: 'Choose a status.' })
  status?: CompanyStatusFilter;

  // Plan code, e.g. STANDARD.
  @Transform(blankToUndefined)
  @IsOptional()
  @Matches(/^[A-Z_]{1,32}$/, { message: 'Choose a plan.' })
  plan?: string;

  @Transform(blankToUndefined)
  @IsOptional()
  @IsString()
  @MaxLength(80)
  town?: string;

  // Joined on or after this instant.
  @Transform(blankToUndefined)
  @IsOptional()
  @IsDateString({}, { message: 'Use an ISO date.' })
  joinedAfter?: string;

  @IsOptional()
  @IsIn(['newest', 'oldest', 'name'], { message: 'Choose newest, oldest or name.' })
  sort?: 'newest' | 'oldest' | 'name';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;
}

export class PageQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;
}

const DAYS_MESSAGE = `Enter a whole number of days (0 to ${MAX_TRIAL_DAYS}).`;
const MONTHS_MESSAGE = `Enter a whole number of months (1 to ${MAX_PAID_MONTHS}).`;

// A payment the platform team received for a company.
export class RecordPaymentDto {
  @IsInt({ message: MONTHS_MESSAGE })
  @Min(1, { message: MONTHS_MESSAGE })
  @Max(MAX_PAID_MONTHS, { message: MONTHS_MESSAGE })
  months: number;

  // E.g. how the payment was received. Kept on the invoice.
  @Transform(blankToUndefined)
  @IsOptional()
  @IsString()
  @MaxLength(200, { message: 'Keep the note under 200 characters.' })
  note?: string;
}

// Before the Owner accepts the invite: `days`, the trial's length. After:
// `endsOn`, its last day.
export class ChangeTrialDto {
  @IsOptional()
  @IsInt({ message: DAYS_MESSAGE })
  @Min(0, { message: DAYS_MESSAGE })
  @Max(MAX_TRIAL_DAYS, { message: DAYS_MESSAGE })
  days?: number;

  // A Sri Lanka calendar day, "2027-01-31".
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Choose a date.' })
  endsOn?: string;
}

// Shown in the enforcement log and the company's history.
export class CompanyStatusChangeDto {
  @Transform(trim)
  @IsString()
  @Length(3, 500, { message: 'Give a reason (3 to 500 characters).' })
  reason: string;
}
