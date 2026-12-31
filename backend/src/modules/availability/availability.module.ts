import { Module } from '@nestjs/common';
import { BlocksModule } from '../blocks/blocks.module.js';
import { RoomTypesModule } from '../room-types/room-types.module.js';
import { UnitsModule } from '../units/units.module.js';
import { AvailabilityController } from './availability.controller.js';
import { AvailabilityService } from './availability.service.js';

@Module({
  imports: [RoomTypesModule, UnitsModule, BlocksModule],
  controllers: [AvailabilityController],
  providers: [AvailabilityService],
})
export class AvailabilityModule {}
