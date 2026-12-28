import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { CurrentStaff } from '../../common/decorators/current-staff.decorator.js';
import { OwnerOnly } from '../staff/guards/staff-roles.guard.js';
import { OwnerWhenSuspended, StaffOnly } from '../staff/guards/staff.guard.js';
import type { SignedInStaff } from '../staff/staff.service.js';
import { ChangePlanDto } from './dto/change-plan.dto.js';
import { SubscriptionManagementService } from './subscription-management.service.js';

// Subscription & Plan. Every staff role may read (the Back Office gives Front
// Desk the Manager's view until its own design arrives); only the Owner changes.
// Every route stays open to the Owner of a suspended company, so they can pay.
@Controller('subscription')
export class SubscriptionManagementController {
  constructor(private readonly subscription: SubscriptionManagementService) {}

  @Get()
  @StaffOnly()
  @OwnerWhenSuspended()
  async details(@CurrentStaff() actor: SignedInStaff) {
    return { subscription: await this.subscription.details(actor) };
  }

  // Overview card and sidebar.
  @Get('summary')
  @StaffOnly()
  @OwnerWhenSuspended()
  summary(@CurrentStaff() actor: SignedInStaff) {
    return this.subscription.summary(actor);
  }

  @Get('invoices/:invoiceId')
  @StaffOnly()
  @OwnerWhenSuspended()
  async invoice(
    @CurrentStaff() actor: SignedInStaff,
    @Param('invoiceId', ParseUUIDPipe) invoiceId: string,
  ) {
    return { invoice: await this.subscription.invoice(actor, invoiceId) };
  }

  @Post('plan')
  @HttpCode(HttpStatus.OK)
  @OwnerOnly()
  @OwnerWhenSuspended()
  async changePlan(
    @CurrentStaff() actor: SignedInStaff,
    @Body() body: ChangePlanDto,
  ) {
    return {
      subscription: await this.subscription.changePlan(actor, body.planId),
    };
  }

  @Post('cancel')
  @HttpCode(HttpStatus.OK)
  @OwnerOnly()
  @OwnerWhenSuspended()
  async cancel(@CurrentStaff() actor: SignedInStaff) {
    return { subscription: await this.subscription.cancel(actor) };
  }

  @Post('reactivate')
  @HttpCode(HttpStatus.OK)
  @OwnerOnly()
  @OwnerWhenSuspended()
  async reactivate(@CurrentStaff() actor: SignedInStaff) {
    return { subscription: await this.subscription.reactivate(actor) };
  }
}
