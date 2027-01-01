import { Transform, Type } from 'class-transformer';
import { IsDefined, IsEmail, IsInt, IsOptional, IsString, Length, Matches, Max, MaxLength, Min, ValidateNested } from 'class-validator';
import { LK_PHONE_PATTERN, normaliseEmail, normaliseSriLankanPhone } from '../../../common/validation/normalise.js';
import { SUBDOMAIN_PATTERN } from '../../domains/domains.service.js';
import { MAX_PAID_MONTHS, MAX_TRIAL_DAYS } from '../../subscriptions/billing.rules.js';

type Value = { value: unknown };
const trim = ({ value }: Value) => (typeof value === 'string' ? value.trim() : value);
// Optional text: blank means "not given".
const optionalText = ({ value }: Value) => (typeof value === 'string' ? value.trim() || undefined : value);
const lower = ({ value }: Value) => (typeof value === 'string' ? value.trim().toLowerCase() : value);
const upper = ({ value }: Value) => (typeof value === 'string' ? value.trim().toUpperCase() : value);
const email = ({ value }: Value) => (typeof value === 'string' ? normaliseEmail(value) : value);
const phone = ({ value }: Value) => (typeof value === 'string' ? normaliseSriLankanPhone(value) : value);

const CODE_PATTERN = /^[A-Z][A-Z0-9_]*$/;
const DAYS_MESSAGE = `Enter a whole number of days (0 to ${MAX_TRIAL_DAYS}).`;
const MONTHS_MESSAGE = `Enter a whole number of months (1 to ${MAX_PAID_MONTHS}).`;

export class CompanyInputDto {
  @Transform(trim)
  @IsString()
  @Length(2, 120, { message: 'Enter the company name (2 to 120 characters).' })
  name: string;

  @Transform(lower)
  @IsString()
  @Matches(SUBDOMAIN_PATTERN, { message: '3–40 characters: lowercase letters, digits and hyphens; no hyphen at the ends.' })
  subdomain: string;

  @Transform(trim)
  @IsString()
  @Length(1, 80, { message: 'Enter the town or area (up to 80 characters).' })
  town: string;

  @IsOptional()
  @Transform(optionalText)
  @IsString()
  @Length(1, 160)
  legalName?: string;

  @IsOptional()
  @Transform(optionalText)
  @IsString()
  @Length(1, 40)
  registrationNo?: string;

  @Transform(upper)
  @IsString()
  @Matches(CODE_PATTERN, { message: 'Choose a plan.' })
  planCode: string;
}

export class AddressInputDto {
  @Transform(trim)
  @IsString()
  @Length(1, 160, { message: 'Enter the street address (up to 160 characters).' })
  line1: string;

  @IsOptional()
  @Transform(optionalText)
  @IsString()
  @Length(1, 160)
  line2?: string;

  @Transform(trim)
  @IsString()
  @Length(1, 80, { message: 'Enter the town or city (up to 80 characters).' })
  city: string;

  @IsInt({ message: 'Choose a district.' })
  @Min(1)
  @Max(32767)
  districtId: number;

  @IsOptional()
  @Transform(optionalText)
  @IsString()
  @Matches(/^\d{5}$/, { message: 'Postal codes in Sri Lanka have 5 digits.' })
  postalCode?: string;
}

export class PropertyInputDto {
  @Transform(trim)
  @IsString()
  @Length(2, 120, { message: 'Enter the property name (2 to 120 characters).' })
  name: string;

  @Transform(upper)
  @IsString()
  @Matches(CODE_PATTERN, { message: 'Choose a property type.' })
  typeCode: string;

  @IsDefined()
  @ValidateNested()
  @Type(() => AddressInputDto)
  address: AddressInputDto;
}

export class OwnerInputDto {
  @Transform(trim)
  @IsString()
  @Length(2, 120, { message: "Enter the Owner's name (2 to 120 characters)." })
  fullName: string;

  @Transform(email)
  @IsEmail({}, { message: 'Enter a valid email address.' })
  @MaxLength(254)
  email: string;

  @Transform(phone)
  @IsString()
  @Matches(LK_PHONE_PATTERN, { message: 'Enter a Sri Lankan phone number, e.g. 077 123 4567 or +94 77 123 4567.' })
  phone: string;
}

// The access the company starts with. Left out: the default trial.
export class BillingInputDto {
  // Days of free trial from the day the Owner accepts the invite; 0 = no trial.
  @IsOptional()
  @IsInt({ message: DAYS_MESSAGE })
  @Min(0, { message: DAYS_MESSAGE })
  @Max(MAX_TRIAL_DAYS, { message: DAYS_MESSAGE })
  trialDays?: number;

  // The Owner has already paid for this many months; they start today and
  // there is no trial.
  @IsOptional()
  @IsInt({ message: MONTHS_MESSAGE })
  @Min(1, { message: MONTHS_MESSAGE })
  @Max(MAX_PAID_MONTHS, { message: MONTHS_MESSAGE })
  paidMonths?: number;

  // E.g. how the payment was received. Kept on the invoice.
  @IsOptional()
  @Transform(optionalText)
  @IsString()
  @Length(1, 200, { message: 'Keep the note under 200 characters.' })
  paymentNote?: string;
}

// Everything the platform team enters to open a company: the company, its
// first property, its Owner and (optionally) the access it starts with.
export class CreateCompanyDto {
  @IsDefined()
  @ValidateNested()
  @Type(() => CompanyInputDto)
  company: CompanyInputDto;

  @IsDefined()
  @ValidateNested()
  @Type(() => PropertyInputDto)
  property: PropertyInputDto;

  @IsDefined()
  @ValidateNested()
  @Type(() => OwnerInputDto)
  owner: OwnerInputDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => BillingInputDto)
  billing?: BillingInputDto;
}
