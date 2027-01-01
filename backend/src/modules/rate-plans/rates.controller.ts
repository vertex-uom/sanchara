import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { CurrentStaff } from '../../common/decorators/current-staff.decorator.js';
import { StaffRoles } from '../staff/guards/staff-roles.guard.js';
import type { SignedInStaff } from '../staff/staff.service.js';
import {
  CreateRatePlanDto,
  RatesQueryDto,
  SaveRatesDto,
} from './dto/rates.dto.js';
import { RatesService } from './rates.service.js';

const PropertyId = () => Param('propertyId', ParseUUIDPipe);

// Rate plans and the rate grid of one property. Owner and Manager only, never Front Desk.
@Controller('properties/:propertyId')
@StaffRoles('owner', 'manager')
export class RatesController {
  constructor(private readonly rates: RatesService) {}

  @Get('rate-plans')
  async listPlans(
    @CurrentStaff() actor: SignedInStaff,
    @PropertyId() propertyId: string,
  ) {
    return { plans: await this.rates.listPlans(actor, propertyId) };
  }

  @Post('rate-plans')
  async createPlan(
    @CurrentStaff() actor: SignedInStaff,
    @PropertyId() propertyId: string,
    @Body() body: CreateRatePlanDto,
  ) {
    return { plan: await this.rates.createPlan(actor, propertyId, body) };
  }

  // ?residency=resident|non-resident&planId=... (no plan: the first).
  @Get('rates')
  view(
    @CurrentStaff() actor: SignedInStaff,
    @PropertyId() propertyId: string,
    @Query() query: RatesQueryDto,
  ) {
    return this.rates.view(actor, propertyId, query);
  }

  @Put('rates')
  @HttpCode(HttpStatus.OK)
  save(
    @CurrentStaff() actor: SignedInStaff,
    @PropertyId() propertyId: string,
    @Body() body: SaveRatesDto,
  ) {
    return this.rates.save(actor, propertyId, body);
  }
}
