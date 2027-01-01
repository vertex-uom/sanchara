import { Transform, Type } from 'class-transformer';
import { IsDefined, IsInt, IsString, Matches, Max, Min, ValidateIf, ValidateNested } from 'class-validator';
import { MAX_PLAN_LIMIT, PLAN_PRICE_PATTERN } from '../../subscriptions/plan.rules.js';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const unlimited = (_: object, value: unknown) => value !== null;

export const PRICE_MESSAGE = 'Enter a price from 0 to 500,000, with up to 2 decimals.';
const LIMIT_MESSAGE = `Enter a whole number from 1 to ${MAX_PLAN_LIMIT}, or leave it empty for no limit.`;

// Each limit is a number, or null for no limit.
export class PlanLimitsDto {
  @ValidateIf(unlimited)
  @IsInt({ message: LIMIT_MESSAGE })
  @Min(1, { message: LIMIT_MESSAGE })
  @Max(MAX_PLAN_LIMIT, { message: LIMIT_MESSAGE })
  properties: number | null;

  @ValidateIf(unlimited)
  @IsInt({ message: LIMIT_MESSAGE })
  @Min(1, { message: LIMIT_MESSAGE })
  @Max(MAX_PLAN_LIMIT, { message: LIMIT_MESSAGE })
  units: number | null;

  @ValidateIf(unlimited)
  @IsInt({ message: LIMIT_MESSAGE })
  @Min(1, { message: LIMIT_MESSAGE })
  @Max(MAX_PLAN_LIMIT, { message: LIMIT_MESSAGE })
  staffAccounts: number | null;
}

// A plan's price and limits, all of them (nothing is left as it was).
export class UpdatePlanDto {
  // In the plan's currency, as typed: "6900" or "6900.50".
  @Transform(trim)
  @IsString({ message: PRICE_MESSAGE })
  @Matches(PLAN_PRICE_PATTERN, { message: PRICE_MESSAGE })
  monthlyPrice: string;

  @IsDefined({ message: 'Give the limits.' })
  @ValidateNested()
  @Type(() => PlanLimitsDto)
  limits: PlanLimitsDto;
}
