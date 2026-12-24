import { Module } from '@nestjs/common';
import { PropertiesModule } from '../properties/properties.module.js';
import { StaffModule } from '../staff/staff.module.js';
import { SubscriptionManagementModule } from '../subscription-management/subscription-management.module.js';
import { AttentionService } from './attention.service.js';
import { DashboardController } from './dashboard.controller.js';

// The Back Office Overview's own data. Its other cards come from the reports
// (KPIs), audit trail (recent activity) and subscription (plan card) modules.
@Module({
  imports: [PropertiesModule, StaffModule, SubscriptionManagementModule],
  controllers: [DashboardController],
  providers: [AttentionService],
})
export class DashboardModule {}
