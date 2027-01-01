import { Module } from '@nestjs/common';
import { AdminNotificationsModule } from '../admin-notifications/admin-notifications.module.js';
import { AuditModule } from '../audit/audit.module.js';
import { StaffModule } from '../staff/staff.module.js';
import { WebsiteAssistanceController } from './website-assistance.controller.js';
import { WebsiteAssistanceRepository } from './website-assistance.repository.js';
import { WebsiteAssistanceService } from './website-assistance.service.js';
import { WebsiteTemplatesService } from './website-templates.js';

// Company websites. So far: requests for WEMIXT to build one (website
// assistance) and the templates a site is built from.
@Module({
  imports: [StaffModule, AuditModule, AdminNotificationsModule],
  controllers: [WebsiteAssistanceController],
  providers: [WebsiteAssistanceService, WebsiteAssistanceRepository, WebsiteTemplatesService],
  exports: [WebsiteAssistanceService, WebsiteTemplatesService],
})
export class WebsiteModule {}
