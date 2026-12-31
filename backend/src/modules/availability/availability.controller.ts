import { Controller, Get, Param, Query } from '@nestjs/common';
import { AvailabilityService } from './availability.service.js';
import { AvailabilityQuery } from './dto/availability.dto.js';

@Controller('properties/:propertyId/availability')
export class AvailabilityController {
  constructor(private readonly availability: AvailabilityService) {}

  @Get()
  search(@Param('propertyId') propertyId: string, @Query() query: AvailabilityQuery) {
    return this.availability.search(propertyId, query);
  }
}
