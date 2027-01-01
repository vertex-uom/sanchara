import {
  Controller,
  Get,
  Header,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { AppException } from '../../../common/errors/app-exception.js';
import { PropertyMediaService } from './property-media.service.js';

// Public: logos and photos appear on guest websites and booking confirmations.
// Each upload has its own id, so a URL's content never changes and can be cached.
@Controller('media')
export class MediaFilesController {
  constructor(private readonly media: PropertyMediaService) {}

  @Get(':mediaId')
  @Header('Cache-Control', 'public, max-age=31536000, immutable')
  @Header('X-Content-Type-Options', 'nosniff')
  async file(
    @Param('mediaId', ParseUUIDPipe) mediaId: string,
    @Res() response: Response,
  ) {
    const file = await this.media.file(mediaId);
    if (!file)
      throw new AppException(
        HttpStatus.NOT_FOUND,
        'NOT_FOUND',
        'That image no longer exists.',
      );
    response.type(file.contentType).send(Buffer.from(file.data));
  }
}
