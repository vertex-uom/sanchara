import { Module } from '@nestjs/common';
import { PropertiesModule } from '../properties/properties.module.js';
import { RoomTypesModule } from '../room-types/room-types.module.js';
import { UnitsController } from './units.controller.js';
import { UnitsRepository } from './units.repository.js';
import { UnitsService } from './units.service.js';

@Module({
  imports: [PropertiesModule, RoomTypesModule],
  controllers: [UnitsController],
  providers: [UnitsService, UnitsRepository],
  exports: [UnitsService],
})
export class UnitsModule {}
