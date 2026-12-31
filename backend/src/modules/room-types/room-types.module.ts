import { Module } from '@nestjs/common';
import { PropertiesModule } from '../properties/properties.module.js';
import { RoomTypesController } from './room-types.controller.js';
import { RoomTypesRepository } from './room-types.repository.js';
import { RoomTypesService } from './room-types.service.js';

@Module({
  imports: [PropertiesModule],
  controllers: [RoomTypesController],
  providers: [RoomTypesService, RoomTypesRepository],
  exports: [RoomTypesService],
})
export class RoomTypesModule {}
