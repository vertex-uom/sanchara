import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { CurrentStaff } from '../../common/decorators/current-staff.decorator.js';
import { StaffRoles } from '../staff/guards/staff-roles.guard.js';
import type { SignedInStaff } from '../staff/staff.service.js';
import { ActivityQueryDto, AuditQueryDto } from './dto/audit-query.dto.js';
import { AuditTrailService } from './audit-trail.service.js';

const PropertyId = () => Param('propertyId', ParseUUIDPipe);

@Controller('properties/:propertyId')
export class AuditTrailController {
  constructor(private readonly trail: AuditTrailService) {}

  // The Audit Trail page: Owner only.
  // ?from&to (Sri Lanka days) &category &staffId &role &action &q &page
  @Get('audit')
  @StaffRoles('owner')
  page(
    @CurrentStaff() actor: SignedInStaff,
    @PropertyId() propertyId: string,
    @Query() query: AuditQueryDto,
  ) {
    return this.trail.page(actor, propertyId, query);
  }

  @Get('audit/:entryId')
  @StaffRoles('owner')
  async entry(
    @CurrentStaff() actor: SignedInStaff,
    @PropertyId() propertyId: string,
    @Param('entryId', ParseUUIDPipe) entryId: string,
  ) {
    return { entry: await this.trail.entry(actor, propertyId, entryId) };
  }

  // Overview's "Recent activity": Owner and Manager.
  @Get('activity')
  @StaffRoles('owner', 'manager')
  async activity(
    @CurrentStaff() actor: SignedInStaff,
    @PropertyId() propertyId: string,
    @Query() query: ActivityQueryDto,
  ) {
    return { entries: await this.trail.activity(actor, propertyId, query) };
  }
}
