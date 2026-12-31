import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import { UnitInputDto } from './dto/unit.dto.js';
import { UnitsService } from './units.service.js';

@Controller('properties/:propertyId/units')
export class UnitsController {
  constructor(private readonly units: UnitsService) {}

  @Get()
  list(@Param('propertyId') propertyId: string) {
    return this.units.list(propertyId);
  }

  @Post()
  create(@Param('propertyId') propertyId: string, @Body() input: UnitInputDto) {
    return this.units.create(propertyId, input);
  }

  @Put(':unitId')
  update(@Param('propertyId') propertyId: string, @Param('unitId') unitId: string, @Body() input: UnitInputDto) {
    return this.units.update(propertyId, unitId, input);
  }

  @Delete(':unitId')
  @HttpCode(204)
  delete(@Param('propertyId') propertyId: string, @Param('unitId') unitId: string) {
    return this.units.delete(propertyId, unitId);
  }
}
