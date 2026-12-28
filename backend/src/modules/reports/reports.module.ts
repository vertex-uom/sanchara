import { Module } from '@nestjs/common';
import { PropertiesModule } from '../properties/properties.module.js';
import { StaffModule } from '../staff/staff.module.js';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module.js';
import { EmptyReportSource, ReportSource } from './report-source.js';
import { ReportsController } from './reports.controller.js';
import { ReportsService } from './reports.service.js';

// Reports and KPIs. Figures come from ReportSource, which is empty until the
// rooms and reservations modules exist (see report-source.ts).
@Module({
  imports: [PropertiesModule, StaffModule, SubscriptionsModule],
  controllers: [ReportsController],
  providers: [
    ReportsService,
    { provide: ReportSource, useClass: EmptyReportSource },
  ],
  exports: [ReportsService],
})
export class ReportsModule {}
