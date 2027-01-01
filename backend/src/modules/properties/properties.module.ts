import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { StaffModule } from '../staff/staff.module.js';
import { PropertiesController } from './properties.controller.js';
import { PropertiesRepository } from './properties.repository.js';
import { PropertiesService } from './properties.service.js';
import { PropertySettingsService } from './property-settings.service.js';
import { MediaFilesController } from './media/media-files.controller.js';
import { PropertyMediaController } from './media/property-media.controller.js';
import { PropertyMediaRepository } from './media/property-media.repository.js';
import { PropertyMediaService } from './media/property-media.service.js';

@Module({
  imports: [StaffModule, AuditModule],
  controllers: [
    PropertiesController,
    PropertyMediaController,
    MediaFilesController,
  ],
  providers: [
    PropertiesRepository,
    PropertiesService,
    PropertySettingsService,
    PropertyMediaRepository,
    PropertyMediaService,
  ],
  exports: [PropertiesService],
})
export class PropertiesModule {}
