import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
} from '@nestjs/common';
import { CurrentStaff } from '../../common/decorators/current-staff.decorator.js';
import { StaffRoles } from '../staff/guards/staff-roles.guard.js';
import type { SignedInStaff } from '../staff/staff.service.js';
import { SeasonDto } from './dto/season.dto.js';
import { SeasonsService } from './seasons.service.js';

const PropertyId = () => Param('propertyId', ParseUUIDPipe);
const SeasonId = () => Param('seasonId', ParseUUIDPipe);

// Seasons of one property (Rates & Seasons). Owner and Manager only, never Front Desk.
@Controller('properties/:propertyId/seasons')
@StaffRoles('owner', 'manager')
export class SeasonsController {
  constructor(private readonly seasons: SeasonsService) {}

  @Get()
  async list(
    @CurrentStaff() actor: SignedInStaff,
    @PropertyId() propertyId: string,
  ) {
    return { seasons: await this.seasons.list(actor, propertyId) };
  }

  @Post()
  async create(
    @CurrentStaff() actor: SignedInStaff,
    @PropertyId() propertyId: string,
    @Body() body: SeasonDto,
  ) {
    return { season: await this.seasons.create(actor, propertyId, body) };
  }

  @Put(':seasonId')
  async update(
    @CurrentStaff() actor: SignedInStaff,
    @PropertyId() propertyId: string,
    @SeasonId() seasonId: string,
    @Body() body: SeasonDto,
  ) {
    return {
      season: await this.seasons.update(actor, propertyId, seasonId, body),
    };
  }

  @Delete(':seasonId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(
    @CurrentStaff() actor: SignedInStaff,
    @PropertyId() propertyId: string,
    @SeasonId() seasonId: string,
  ) {
    await this.seasons.delete(actor, propertyId, seasonId);
  }
}
