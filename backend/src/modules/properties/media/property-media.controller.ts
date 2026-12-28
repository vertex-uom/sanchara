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
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { IsObject, IsUUID } from 'class-validator';
import { CurrentStaff } from '../../../common/decorators/current-staff.decorator.js';
import { OwnerOnly } from '../../staff/guards/staff-roles.guard.js';
import type { SignedInStaff } from '../../staff/staff.service.js';
import { MAX_IMAGE_BYTES, type UploadedImage } from './image-file.js';
import { PropertyMediaService } from './property-media.service.js';

class CoverDto {
  @IsUUID('all', { message: 'Choose a photo.' })
  imageId: string;
}

class CaptionsDto {
  // Photo id -> caption; the service checks each one.
  @IsObject({ message: 'Send the captions to save.' })
  captions: Record<string, string>;
}

const PropertyId = () => Param('propertyId', ParseUUIDPipe);
// One file in the "file" field, kept in memory. The cap is twice the rule, so a
// file a little too big gets the form's field error from the service; anything
// far bigger is cut off here (413).
const OneImage = () =>
  FileInterceptor('file', {
    limits: { fileSize: MAX_IMAGE_BYTES * 2, files: 1 },
  });

// The logo and photo gallery (Property Settings). Owner only.
@Controller('properties/:propertyId/media')
@OwnerOnly()
export class PropertyMediaController {
  constructor(private readonly media: PropertyMediaService) {}

  @Get()
  get(@CurrentStaff() actor: SignedInStaff, @PropertyId() propertyId: string) {
    return this.media.get(actor, propertyId);
  }

  // multipart/form-data with the image in "file".
  @Put('logo')
  @UseInterceptors(OneImage())
  setLogo(
    @CurrentStaff() actor: SignedInStaff,
    @PropertyId() propertyId: string,
    @UploadedFile() file: UploadedImage | undefined,
  ) {
    return this.media.setLogo(actor, propertyId, file);
  }

  @Delete('logo')
  removeLogo(
    @CurrentStaff() actor: SignedInStaff,
    @PropertyId() propertyId: string,
  ) {
    return this.media.removeLogo(actor, propertyId);
  }

  @Post('images')
  @UseInterceptors(OneImage())
  addImage(
    @CurrentStaff() actor: SignedInStaff,
    @PropertyId() propertyId: string,
    @UploadedFile() file: UploadedImage | undefined,
  ) {
    return this.media.addImage(actor, propertyId, file);
  }

  @Delete('images/:imageId')
  removeImage(
    @CurrentStaff() actor: SignedInStaff,
    @PropertyId() propertyId: string,
    @Param('imageId', ParseUUIDPipe) imageId: string,
  ) {
    return this.media.removeImage(actor, propertyId, imageId);
  }

  @Put('cover')
  @HttpCode(HttpStatus.OK)
  setCover(
    @CurrentStaff() actor: SignedInStaff,
    @PropertyId() propertyId: string,
    @Body() body: CoverDto,
  ) {
    return this.media.setCover(actor, propertyId, body.imageId);
  }

  @Put('captions')
  @HttpCode(HttpStatus.OK)
  setCaptions(
    @CurrentStaff() actor: SignedInStaff,
    @PropertyId() propertyId: string,
    @Body() body: CaptionsDto,
  ) {
    return this.media.setCaptions(actor, propertyId, body.captions);
  }
}
