import { Module } from '@nestjs/common';
import { CompaniesModule } from '../companies/companies.module.js';
import { BillingSweeper } from './billing-sweeper.js';
import { SubscriptionsRepository } from './subscriptions.repository.js';
import { SubscriptionsService } from './subscriptions.service.js';

@Module({
  imports: [CompaniesModule],
  providers: [SubscriptionsRepository, SubscriptionsService, BillingSweeper],
  exports: [SubscriptionsService],
})
export class SubscriptionsModule {}
