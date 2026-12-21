import { Module } from '@nestjs/common';
import { StaffModule } from '../staff/staff.module.js';
import { TaxController } from './tax.controller.js';

@Module({
  imports: [StaffModule],
  controllers: [TaxController],
})
export class TaxModule {}
