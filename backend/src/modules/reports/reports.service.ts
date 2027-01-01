import { HttpStatus, Injectable } from '@nestjs/common';
import { AppException } from '../../common/errors/app-exception.js';
import { PropertiesService } from '../properties/properties.service.js';
import type { SignedInStaff } from '../staff/staff.service.js';
import { SubscriptionsService } from '../subscriptions/subscriptions.service.js';
import type { ReportsQueryDto } from './dto/reports.dto.js';
import {
  KPI_KEYS,
  changeRatio,
  dailySeries,
  kpiValue,
  totals,
  type DayFacts,
  type KpiKey,
  type KpiValue,
} from './kpi-math.js';
import {
  colomboToday,
  daysBetween,
  periodRanges,
  type KpiPeriod,
} from './report-periods.js';
import { ReportSource, type ReportRoomType } from './report-source.js';

// Reports page tabs, in display order. A plan with reports includes them all.
// TODO(confirm): v8 has not said which reports each plan includes.
export const REPORT_KEYS = [
  'occupancy',
  'revenue',
  'tax',
  'cancellations',
  'reviews',
] as const;
export type ReportKey = (typeof REPORT_KEYS)[number];

// What the API returns; matches the frontend's types (features/reports/types.ts).
export type KpiView = {
  key: KpiKey;
  period: KpiPeriod;
  value: KpiValue;
  change: { ratio: number; comparisonLabel: string } | null;
  series: number[];
};
export type OccupancyReportView = {
  kpis: Record<KpiKey, KpiValue>;
  byDay: { date: string; ratio: number }[];
  byRoomType: (ReportRoomType & { ratio: number })[];
};
export type ReportsView = {
  reports: ReportKey[];
  roomTypes: ReportRoomType[];
  occupancy: OccupancyReportView | null;
};

const MAX_RANGE_DAYS = 366;
const ALL_ROOM_TYPES = 'all';
const invalid = (fieldErrors: Record<string, string[]>) =>
  new AppException(
    HttpStatus.BAD_REQUEST,
    'VALIDATION_FAILED',
    'Some fields are invalid.',
    fieldErrors,
  );
const occupancyOf = (facts: DayFacts[]) => {
  const value = kpiValue('occupancy', totals(facts));
  return value.kind === 'ratio' ? value.ratio : 0;
};

// KPIs (Overview and Reports) and the Reports page for one property.
@Injectable()
export class ReportsService {
  constructor(
    private readonly properties: PropertiesService,
    private readonly subscriptions: SubscriptionsService,
    private readonly source: ReportSource,
  ) {}

  async kpi(
    actor: SignedInStaff,
    propertyId: string,
    key: KpiKey,
    period: KpiPeriod,
    today = colomboToday(),
  ): Promise<KpiView> {
    await this.properties.requireForCompany(propertyId, actor.company.id);
    const { current, previous, comparisonLabel } = periodRanges(period, today);
    const [now, before] = await Promise.all([
      this.source.facts(propertyId, current.from, current.to),
      this.source.facts(propertyId, previous.from, previous.to),
    ]);
    const nowTotals = totals(now);
    const beforeTotals = totals(before);
    const value = kpiValue(key, nowTotals);
    const ratio = changeRatio(value, kpiValue(key, beforeTotals), beforeTotals);
    return {
      key,
      period,
      value,
      change: ratio === null ? null : { ratio, comparisonLabel },
      series: dailySeries(key, now, daysBetween(current)),
    };
  }

  async reports(
    actor: SignedInStaff,
    propertyId: string,
    query: ReportsQueryDto,
  ): Promise<ReportsView> {
    await this.properties.requireForCompany(propertyId, actor.company.id);
    const range = { from: query.from, to: query.to };
    if (Number.isNaN(Date.parse(range.from)))
      throw invalid({ from: ['Enter the start date.'] });
    if (Number.isNaN(Date.parse(range.to)))
      throw invalid({ to: ['Enter the end date.'] });
    if (range.to < range.from)
      throw invalid({
        to: ['The end date must be on or after the start date.'],
      });
    const days = daysBetween(range);
    if (days.length > MAX_RANGE_DAYS)
      throw invalid({ to: ['Choose a range of a year or less.'] });

    const subscription = await this.subscriptions.findCurrent(actor.company.id);
    const reports = subscription?.plan.hasReports ? [...REPORT_KEYS] : [];
    const roomTypes = await this.source.roomTypes(propertyId);
    if (!reports.length) return { reports, roomTypes, occupancy: null };

    const roomType =
      query.roomType && query.roomType !== ALL_ROOM_TYPES
        ? query.roomType
        : null;
    const facts = (
      await this.source.facts(propertyId, range.from, range.to)
    ).filter((fact) => !roomType || fact.roomTypeId === roomType);
    // No units to sell in the range: nothing to report.
    if (!facts.some((fact) => fact.available > 0))
      return { reports, roomTypes, occupancy: null };

    const sum = totals(facts);
    return {
      reports,
      roomTypes,
      occupancy: {
        kpis: Object.fromEntries(
          KPI_KEYS.map((key) => [key, kpiValue(key, sum)]),
        ) as Record<KpiKey, KpiValue>,
        byDay: days.map((date) => ({
          date,
          ratio: occupancyOf(facts.filter((fact) => fact.date === date)),
        })),
        byRoomType: roomTypes
          .filter((type) => !roomType || type.id === roomType)
          .map((type) => ({
            ...type,
            ratio: occupancyOf(
              facts.filter((fact) => fact.roomTypeId === type.id),
            ),
          })),
      },
    };
  }
}
