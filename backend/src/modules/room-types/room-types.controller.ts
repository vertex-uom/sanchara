import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import { RoomTypeInputDto } from './dto/room-type.dto.js';
import { RoomTypesService } from './room-types.service.js';

@Controller('properties/:propertyId/room-types')
export class RoomTypesController {
  constructor(private readonly roomTypes: RoomTypesService) {}

  @Get()
  list(@Param('propertyId') propertyId: string) {
    return this.roomTypes.list(propertyId);
  }

  @Post()
  create(@Param('propertyId') propertyId: string, @Body() input: RoomTypeInputDto) {
    return this.roomTypes.create(propertyId, input);
  }

  @Put(':roomTypeId')
  update(@Param('propertyId') propertyId: string, @Param('roomTypeId') roomTypeId: string, @Body() input: RoomTypeInputDto) {
    return this.roomTypes.update(propertyId, roomTypeId, input);
  }

  @Delete(':roomTypeId')
  @HttpCode(204)
  delete(@Param('propertyId') propertyId: string, @Param('roomTypeId') roomTypeId: string) {
    return this.roomTypes.delete(propertyId, roomTypeId);
  }
}
