import { Body, Controller, Get, Param, Put } from '@nestjs/common';
import { CurrentAdmin } from '../../common/decorators/current-admin.decorator.js';
import type { AdminProfile } from '../auth/admins/admins.service.js';
import { AdminOnly } from '../auth/guards/admin.guard.js';
import { ConfigurationService } from './configuration.service.js';
import { UpdatePlanDto } from './dto/configuration.dto.js';

// Platform Admin: Platform Configuration. Admins only.
@Controller('admin/configuration')
@AdminOnly()
export class ConfigurationController {
  constructor(private readonly configuration: ConfigurationService) {}

  // Plans with their limits and company counts, the platform domain with its
  // reserved subdomains, and the website templates.
  @Get()
  get() {
    return this.configuration.get();
  }

  // Changes a plan's price and limits; `code` as in the list, e.g. STANDARD.
  @Put('plans/:code')
  async changePlan(@CurrentAdmin() admin: AdminProfile, @Param('code') code: string, @Body() body: UpdatePlanDto) {
    return { plan: await this.configuration.changePlan(admin, code, body) };
  }
}
