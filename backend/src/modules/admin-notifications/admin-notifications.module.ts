import { Module } from '@nestjs/common';
import { AdminNotificationsRepository } from './admin-notifications.repository.js';
import { AdminNotificationsService } from './admin-notifications.service.js';

// System (in-app) notifications for the platform team; never email or
// WhatsApp. Imports no feature module, so any module can raise one. The
// admin routes are in platform-admin (AdminNotificationsController).
@Module({
  providers: [AdminNotificationsService, AdminNotificationsRepository],
  exports: [AdminNotificationsService],
})
export class AdminNotificationsModule {}
