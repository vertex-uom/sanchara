import { Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export const AUDIT_CATEGORIES = [
  'rate',
  'reservation',
  'payment',
  'refund',
  'block',
  'staff',
] as const;
export const AUDIT_ACTIONS = ['created', 'updated', 'deleted'] as const;
export const AUDIT_ROLES = ['owner', 'manager', 'front-desk'] as const;
export type AuditCategory = (typeof AUDIT_CATEGORIES)[number];
export type AuditAction = (typeof AUDIT_ACTIONS)[number];
export type AuditRoleName = (typeof AUDIT_ROLES)[number];

// TODO(confirm): v8 has not set the page size; same as the Back Office.
export const AUDIT_PAGE_SIZE = 25;
// Entries are kept for a year, so a range never needs to be longer.
export const AUDIT_MAX_RANGE_DAYS = 366;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const blankToUndefined = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() || undefined : value;

// GET /audit. Dates are Sri Lanka calendar days, both inclusive.
export class AuditQueryDto {
  @IsOptional()
  @IsIn(AUDIT_CATEGORIES, { message: 'Choose a category.' })
  category?: AuditCategory;

  @Matches(ISO_DATE, { message: 'Enter the start date.' })
  from: string;

  @Matches(ISO_DATE, { message: 'Enter the end date.' })
  to: string;

  @IsOptional()
  @IsUUID('all', { message: 'Choose a staff member.' })
  staffId?: string;

  @IsOptional()
  @IsIn(AUDIT_ROLES, { message: 'Choose a role.' })
  role?: AuditRoleName;

  @IsOptional()
  @IsIn(AUDIT_ACTIONS, { message: 'Choose created, updated or deleted.' })
  action?: AuditAction;

  // Matches the record, unit or staff member's name, ignoring case.
  @Transform(blankToUndefined)
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  page?: number;
}

export class ActivityQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10)
  limit?: number;
}
