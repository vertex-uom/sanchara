import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

// Same limits as the Back Office editor (frontend/src/features/packages/config.ts).
// TODO(confirm): v8 has not set package limits. maxPrice is in whole rupees.
export const PACKAGE_LIMITS = {
  name: 80,
  tagline: 140,
  dayTitle: 40,
  dayNote: 60,
  itemName: 60,
  itemDescription: 100,
  nights: 30,
  days: 14,
  itemsPerDay: 10,
  maxPrice: 10_000_000,
  search: 100,
} as const;

export const PACKAGE_STATUSES = ['active', 'draft'] as const;
export const PACKAGE_THEMES = [
  'surf',
  'wellness',
  'hill-country',
  'general',
] as const;
export const ITEM_KINDS = ['room', 'meal', 'transfer', 'activity'] as const;
export const PAYMENT_MODES = ['online', 'property'] as const;
export type PackageStatusName = (typeof PACKAGE_STATUSES)[number];
export type PackageThemeName = (typeof PACKAGE_THEMES)[number];
export type ItemKindName = (typeof ITEM_KINDS)[number];
export type PaymentModeName = (typeof PAYMENT_MODES)[number];

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
const blankToUndefined = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() || undefined : value;

export class ListPackagesQueryDto {
  @IsOptional()
  @IsIn(PACKAGE_STATUSES, { message: 'Choose Active or Draft.' })
  status?: PackageStatusName;

  // Matches the name or tagline, ignoring case.
  @Transform(blankToUndefined)
  @IsOptional()
  @IsString()
  @MaxLength(PACKAGE_LIMITS.search)
  q?: string;
}

// New packages start as a draft with an empty first day.
export class CreatePackageDto {
  @Transform(trim)
  @IsString({ message: 'Enter the package name.' })
  @Length(1, PACKAGE_LIMITS.name, {
    message: `Enter the package name (up to ${PACKAGE_LIMITS.name} characters).`,
  })
  name: string;

  @IsIn(PACKAGE_THEMES, { message: 'Choose a theme.' })
  theme: PackageThemeName;

  @IsInt({ message: `Enter 1 to ${PACKAGE_LIMITS.nights} nights.` })
  @Min(1, { message: `Enter 1 to ${PACKAGE_LIMITS.nights} nights.` })
  @Max(PACKAGE_LIMITS.nights, {
    message: `Enter 1 to ${PACKAGE_LIMITS.nights} nights.`,
  })
  nights: number;
}

export class PackageItemDto {
  // An existing item's id keeps it; anything else (a new row) gets a new id.
  @IsOptional()
  @IsString()
  @MaxLength(64)
  id?: string;

  @IsIn(ITEM_KINDS, { message: 'Choose room, meal, transfer or activity.' })
  kind: ItemKindName;

  @Transform(trim)
  @IsString({ message: 'Enter the item name.' })
  @Length(1, PACKAGE_LIMITS.itemName, { message: 'Enter the item name.' })
  name: string;

  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(PACKAGE_LIMITS.itemDescription, {
    message: `Use ${PACKAGE_LIMITS.itemDescription} characters or fewer.`,
  })
  description?: string;

  @IsIn(PAYMENT_MODES, { message: 'Choose paid online or pay at property.' })
  payment: PaymentModeName;

  // LKR minor units (100 x whole rupees) when paid online; null at the property.
  // The service checks it against the payment mode.
  @ValidateIf((_, value) => value !== null)
  @IsInt({ message: 'Enter a price in whole rupees.' })
  priceMinor: number | null;
}

export class PackageDayDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  id?: string;

  @Transform(trim)
  @IsString({ message: 'Give the day a title.' })
  @Length(1, PACKAGE_LIMITS.dayTitle, { message: 'Give the day a title.' })
  title: string;

  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(PACKAGE_LIMITS.dayNote, {
    message: `Use ${PACKAGE_LIMITS.dayNote} characters or fewer.`,
  })
  note?: string;

  @IsArray()
  @ArrayMaxSize(PACKAGE_LIMITS.itemsPerDay, {
    message: `Use ${PACKAGE_LIMITS.itemsPerDay} items or fewer a day.`,
  })
  @ValidateNested({ each: true })
  @Type(() => PackageItemDto)
  items: PackageItemDto[];
}

// Saving replaces the package's details and whole itinerary.
export class SavePackageDto {
  // The version the editor loaded; a different current version is 409 STALE.
  @IsInt()
  @Min(1)
  version: number;

  @Transform(trim)
  @IsString({ message: 'Enter the package name.' })
  @Length(1, PACKAGE_LIMITS.name, {
    message: `Enter the package name (up to ${PACKAGE_LIMITS.name} characters).`,
  })
  name: string;

  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(PACKAGE_LIMITS.tagline, {
    message: `Use ${PACKAGE_LIMITS.tagline} characters or fewer.`,
  })
  tagline?: string;

  @IsIn(PACKAGE_STATUSES, { message: 'Choose Active or Draft.' })
  status: PackageStatusName;

  @IsInt({ message: `Enter 1 to ${PACKAGE_LIMITS.nights} nights.` })
  @Min(1, { message: `Enter 1 to ${PACKAGE_LIMITS.nights} nights.` })
  @Max(PACKAGE_LIMITS.nights, {
    message: `Enter 1 to ${PACKAGE_LIMITS.nights} nights.`,
  })
  nights: number;

  @IsArray()
  @ArrayMinSize(1, { message: 'Add at least one day.' })
  @ArrayMaxSize(PACKAGE_LIMITS.days, {
    message: `Use ${PACKAGE_LIMITS.days} days or fewer.`,
  })
  @ValidateNested({ each: true })
  @Type(() => PackageDayDto)
  days: PackageDayDto[];
}
