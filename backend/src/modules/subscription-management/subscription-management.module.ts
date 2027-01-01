import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { PropertiesModule } from '../properties/properties.module.js';
import { StaffModule } from '../staff/staff.module.js';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module.js';
import { SubscriptionManagementController } from './subscription-management.controller.js';
import { SubscriptionManagementService } from './subscription-management.service.js';

// The Back Office's Subscription & Plan page. Kept out of SubscriptionsModule,
// which onboarding and staff limits use, so that one doesn't depend on staff.
@Module({
  imports: [SubscriptionsModule, StaffModule, PropertiesModule, AuditModule],
  controllers: [SubscriptionManagementController],
  providers: [SubscriptionManagementService],
  // The Overview's "Needs attention" reads the renewal and WhatsApp use.
  exports: [SubscriptionManagementService],
})
export class SubscriptionManagementModule {}
