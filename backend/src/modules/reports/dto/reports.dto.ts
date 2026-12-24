import { IsIn, IsOptional, Matches } from 'class-validator';
import { KPI_PERIODS, type KpiPeriod } from '../report-periods.js';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

// GET /reports. Sri Lanka calendar days, both inclusive.
export class ReportsQueryDto {
  @Matches(ISO_DATE, { message: 'Enter the start date.' })
  from: string;

  @Matches(ISO_DATE, { message: 'Enter the end date.' })
  to: string;

  // A room type id, or "all" (the default).
  @IsOptional()
  @Matches(/^[a-z0-9_-]{1,64}$/, { message: 'Choose a room type.' })
  roomType?: string;
}

export class KpiQueryDto {
  @IsOptional()
  @IsIn(KPI_PERIODS, { message: 'Choose a period.' })
  period?: KpiPeriod;
}
