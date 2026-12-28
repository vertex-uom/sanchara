import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { CurrentStaff } from '../../common/decorators/current-staff.decorator.js';
import { StaffRoles } from '../staff/guards/staff-roles.guard.js';
import type { SignedInStaff } from '../staff/staff.service.js';
import { AttentionService } from './attention.service.js';

// The property Overview. Owner and Manager see the same widgets.
@Controller('properties/:propertyId')
@StaffRoles('owner', 'manager')
export class DashboardController {
  constructor(private readonly attention: AttentionService) {}

  @Get('attention')
  async items(
    @CurrentStaff() actor: SignedInStaff,
    @Param('propertyId', ParseUUIDPipe) propertyId: string,
  ) {
    return { items: await this.attention.items(actor, propertyId) };
  }
}
