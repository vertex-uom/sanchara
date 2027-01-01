import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { CurrentStaff } from '../../common/decorators/current-staff.decorator.js';
import { OwnerOnly, StaffRoles } from '../staff/guards/staff-roles.guard.js';
import type { SignedInStaff } from '../staff/staff.service.js';
import { KpiQueryDto, ReportsQueryDto } from './dto/reports.dto.js';
import { KPI_KEYS, type KpiKey } from './kpi-math.js';
import { ReportsService } from './reports.service.js';
import { ParseEnumPipe } from './parse-enum.pipe.js';

const PropertyId = () => Param('propertyId', ParseUUIDPipe);

@Controller('properties/:propertyId')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  // The Reports page: Owner only. ?from&to (Sri Lanka days) &roomType
  @Get('reports')
  @OwnerOnly()
  page(
    @CurrentStaff() actor: SignedInStaff,
    @PropertyId() propertyId: string,
    @Query() query: ReportsQueryDto,
  ) {
    return this.reports.reports(actor, propertyId, query);
  }

  // One KPI card (Overview and Reports): Owner and Manager. ?period=this-month|...
  @Get('kpis/:key')
  @StaffRoles('owner', 'manager')
  kpi(
    @CurrentStaff() actor: SignedInStaff,
    @PropertyId() propertyId: string,
    @Param('key', new ParseEnumPipe(KPI_KEYS)) key: KpiKey,
    @Query() query: KpiQueryDto,
  ) {
    return this.reports.kpi(
      actor,
      propertyId,
      key,
      query.period ?? 'this-month',
    );
  }
}
