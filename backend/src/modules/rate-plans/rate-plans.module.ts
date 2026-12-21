import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { PropertiesModule } from '../properties/properties.module.js';
import { SeasonsModule } from '../seasons/seasons.module.js';
import { StaffModule } from '../staff/staff.module.js';
import { RatesController } from './rates.controller.js';
import { RatesRepository } from './rates.repository.js';
import { RatesService } from './rates.service.js';

// Rate plans and the rate grid (Rates & Seasons).
@Module({
  imports: [PropertiesModule, SeasonsModule, StaffModule, AuditModule],
  controllers: [RatesController],
  providers: [RatesRepository, RatesService],
  // Pricing will read rates through this.
  exports: [RatesService],
})
export class RatePlansModule {}
