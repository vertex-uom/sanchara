import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { PropertiesModule } from '../properties/properties.module.js';
import { StaffModule } from '../staff/staff.module.js';
import { SeasonsController } from './seasons.controller.js';
import { SeasonsRepository } from './seasons.repository.js';
import { SeasonsService } from './seasons.service.js';

@Module({
  imports: [PropertiesModule, StaffModule, AuditModule],
  controllers: [SeasonsController],
  providers: [SeasonsRepository, SeasonsService],
  // Rates and pricing read seasons through this.
  exports: [SeasonsService],
})
export class SeasonsModule {}
