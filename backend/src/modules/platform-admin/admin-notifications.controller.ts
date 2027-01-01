import { Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { CurrentAdmin } from '../../common/decorators/current-admin.decorator.js';
import { AdminNotificationsService } from '../admin-notifications/admin-notifications.service.js';
import type { AdminProfile } from '../auth/admins/admins.service.js';
import { AdminOnly } from '../auth/guards/admin.guard.js';

// Platform Admin: the signed-in admin's system notifications (the console bell). Admins only.
@Controller('admin/notifications')
@AdminOnly()
export class AdminNotificationsController {
  constructor(private readonly notifications: AdminNotificationsService) {}

  // The newest 30 of the last 30 days, newest first, plus the unread total.
  @Get()
  feed(@CurrentAdmin() admin: AdminProfile) {
    return this.notifications.feed(admin.id);
  }

  @Post('read-all')
  @HttpCode(HttpStatus.NO_CONTENT)
  markAllRead(@CurrentAdmin() admin: AdminProfile) {
    return this.notifications.markAllRead(admin.id);
  }

  @Post(':id/read')
  @HttpCode(HttpStatus.NO_CONTENT)
  markRead(@CurrentAdmin() admin: AdminProfile, @Param('id', ParseUUIDPipe) id: string) {
    return this.notifications.markRead(admin.id, id);
  }
}
