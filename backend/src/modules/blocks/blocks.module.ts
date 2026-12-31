import { Module } from '@nestjs/common';
import { PropertiesModule } from '../properties/properties.module.js';
import { UnitsModule } from '../units/units.module.js';
import { BlocksController } from './blocks.controller.js';
import { BlocksRepository } from './blocks.repository.js';
import { BlocksService } from './blocks.service.js';

@Module({
  imports: [PropertiesModule, UnitsModule],
  controllers: [BlocksController],
  providers: [BlocksService, BlocksRepository],
  exports: [BlocksService],
})
export class BlocksModule {}
