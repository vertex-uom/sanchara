import { HttpStatus, Injectable } from '@nestjs/common';
import { AppException } from '../../../common/errors/app-exception.js';
import type { Db } from '../../../common/prisma/db.js';
import { PrismaService } from '../../../common/prisma/prisma.service.js';
import {
  auditDetails,
  auditText,
  type AuditChange,
} from '../../audit/audit-details.js';
import { AuditService } from '../../audit/audit.service.js';
import type { SignedInStaff } from '../../staff/staff.service.js';
import { PropertiesService } from '../properties.service.js';
import {
  LOGO_TYPES,
  MAX_IMAGE_BYTES,
  MAX_PHOTOS,
  PHOTO_TYPES,
  detectImageType,
  type ImageType,
  type UploadedImage,
} from './image-file.js';
import { PropertyMediaRepository } from './property-media.repository.js';

// What the API returns; matches the frontend's PropertySettings media fields.
// URLs are paths on this API (the browser adds NEXT_PUBLIC_API_URL).
export type PropertyImageView = { id: string; url: string; caption: string };
export type PropertyMediaView = {
  logoUrl: string | null;
  images: PropertyImageView[];
  coverImageId: string | null;
};

export const mediaUrl = (id: string) => `/v1/media/${id}`;

const CAPTION_MAX = 120;
const invalid = (field: string, message: string) =>
  new AppException(
    HttpStatus.BAD_REQUEST,
    'VALIDATION_FAILED',
    'Some fields are invalid.',
    { [field]: [message] },
  );
const imageNotFound = () =>
  new AppException(
    HttpStatus.NOT_FOUND,
    'NOT_FOUND',
    'That image no longer exists.',
  );

// The logo and photo gallery of one property (Property Settings, Owner only).
// TODO(storage): bytes live in property_media.data until object storage is chosen.
@Injectable()
export class PropertyMediaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly repository: PropertyMediaRepository,
    private readonly properties: PropertiesService,
    private readonly audit: AuditService,
  ) {}

  async get(
    actor: SignedInStaff,
    propertyId: string,
  ): Promise<PropertyMediaView> {
    await this.properties.requireForCompany(propertyId, actor.company.id);
    return this.view(actor.company.id, propertyId);
  }

  // Each property's cover photo, else its logo, by property id (property switcher).
  async thumbnails(companyId: string): Promise<Map<string, string>> {
    const rows = await this.repository.thumbnailsFor(companyId);
    const byProperty = new Map<string, string>();
    for (const row of [...rows].sort((a, b) =>
      a.kind === b.kind ? 0 : a.kind === 'IMAGE' ? -1 : 1,
    )) {
      if (!byProperty.has(row.propertyId))
        byProperty.set(row.propertyId, mediaUrl(row.id));
    }
    return byProperty;
  }

  // The public image route. Null when it doesn't exist.
  file(id: string) {
    return this.repository.findFile(id);
  }

  // Replaces the logo; a new upload gets a new id (and so a new URL).
  async setLogo(
    actor: SignedInStaff,
    propertyId: string,
    file: UploadedImage | undefined,
  ): Promise<PropertyMediaView> {
    const type = this.check(
      file,
      'logo',
      LOGO_TYPES,
      'Choose a JPG or PNG image.',
    );
    return this.change(
      actor,
      propertyId,
      'property.logo_changed',
      'Logo',
      async (tx, current) => {
        await this.repository.deleteLogo(propertyId, tx);
        await this.repository.create(
          {
            companyId: actor.company.id,
            propertyId,
            kind: 'LOGO',
            contentType: type,
            bytes: file!.buffer,
          },
          tx,
        );
        return [
          {
            field: 'Logo',
            before: auditText(current.logoUrl ? 'Uploaded' : null),
            after: auditText('New image'),
          },
        ];
      },
    );
  }

  async removeLogo(
    actor: SignedInStaff,
    propertyId: string,
  ): Promise<PropertyMediaView> {
    return this.change(
      actor,
      propertyId,
      'property.logo_removed',
      'Logo',
      async (tx, current) => {
        if (!current.logoUrl) return [];
        await this.repository.deleteLogo(propertyId, tx);
        return [{ field: 'Logo', before: auditText('Uploaded'), after: null }];
      },
    );
  }

  // Adds a photo at the end of the gallery; the first photo becomes the cover.
  async addImage(
    actor: SignedInStaff,
    propertyId: string,
    file: UploadedImage | undefined,
  ): Promise<PropertyMediaView> {
    const type = this.check(
      file,
      'image',
      PHOTO_TYPES,
      'Choose a JPG, PNG or WebP image.',
    );
    return this.change(
      actor,
      propertyId,
      'property.image_added',
      'Gallery',
      async (tx, current) => {
        if (current.images.length >= MAX_PHOTOS)
          throw new AppException(
            HttpStatus.CONFLICT,
            'LIMIT',
            `The gallery holds ${MAX_PHOTOS} photos. Remove one before adding another.`,
          );
        const isCover = current.coverImageId === null;
        await this.repository.create(
          {
            companyId: actor.company.id,
            propertyId,
            kind: 'IMAGE',
            contentType: type,
            bytes: file!.buffer,
            position: current.images.length,
            isCover,
          },
          tx,
        );
        return [
          {
            field: 'Photos',
            before: auditText(String(current.images.length)),
            after: auditText(String(current.images.length + 1)),
          },
        ];
      },
    );
  }

  // Removing the cover makes the next photo the cover.
  async removeImage(
    actor: SignedInStaff,
    propertyId: string,
    imageId: string,
  ): Promise<PropertyMediaView> {
    return this.change(
      actor,
      propertyId,
      'property.image_removed',
      'Gallery',
      async (tx, current) => {
        if (!(await this.repository.deleteImage(propertyId, imageId, tx)))
          throw imageNotFound();
        const rest = current.images.filter((image) => image.id !== imageId);
        if (current.coverImageId === imageId)
          await this.repository.setCover(propertyId, rest[0]?.id ?? null, tx);
        return [
          {
            field: 'Photos',
            before: auditText(String(current.images.length)),
            after: auditText(String(rest.length)),
          },
        ];
      },
    );
  }

  async setCover(
    actor: SignedInStaff,
    propertyId: string,
    imageId: string,
  ): Promise<PropertyMediaView> {
    return this.change(
      actor,
      propertyId,
      'property.cover_changed',
      'Gallery',
      async (tx, current) => {
        const index = current.images.findIndex((image) => image.id === imageId);
        if (index < 0) throw imageNotFound();
        if (current.coverImageId === imageId) return [];
        await this.repository.setCover(propertyId, imageId, tx);
        return [
          {
            field: 'Cover photo',
            before: null,
            after: auditText(`Photo ${index + 1}`),
          },
        ];
      },
    );
  }

  // Captions by photo id; photos not listed keep theirs.
  async setCaptions(
    actor: SignedInStaff,
    propertyId: string,
    captions: unknown,
  ): Promise<PropertyMediaView> {
    if (!captions || typeof captions !== 'object' || Array.isArray(captions))
      throw invalid('captions', 'Send the captions to save.');
    const entries = Object.entries(captions as Record<string, unknown>);
    for (const [id, caption] of entries) {
      if (typeof caption !== 'string' || caption.trim().length > CAPTION_MAX)
        throw invalid(
          `captions.${id}`,
          `Use ${CAPTION_MAX} characters or fewer.`,
        );
    }
    return this.change(
      actor,
      propertyId,
      'property.captions_changed',
      'Gallery',
      async (tx, current) => {
        const changed = entries.filter(([id, caption]) => {
          const image = current.images.find((item) => item.id === id);
          return image && image.caption !== (caption as string).trim();
        });
        for (const [id, caption] of changed)
          await this.repository.setCaption(
            propertyId,
            id,
            (caption as string).trim(),
            tx,
          );
        return changed.length
          ? [
              {
                field: 'Captions',
                before: null,
                after: auditText(`${changed.length} changed`),
              },
            ]
          : [];
      },
    );
  }

  // Type and size, by the file's own bytes. Errors are keyed like the form's field.
  private check(
    file: UploadedImage | undefined,
    field: string,
    allowed: readonly ImageType[],
    wrongType: string,
  ): ImageType {
    if (!file?.buffer?.length)
      throw invalid(field, 'Choose an image to upload.');
    if (file.size > MAX_IMAGE_BYTES)
      throw invalid(field, 'Choose an image of 2MB or less.');
    const type = detectImageType(file.buffer);
    if (!type || !allowed.includes(type)) throw invalid(field, wrongType);
    return type;
  }

  // One locked transaction per change; audited only when something changed.
  private async change(
    actor: SignedInStaff,
    propertyId: string,
    action: string,
    part: string,
    apply: (tx: Db, current: PropertyMediaView) => Promise<AuditChange[]>,
  ): Promise<PropertyMediaView> {
    await this.properties.requireForCompany(propertyId, actor.company.id);
    return this.prisma.$transaction(async (tx) => {
      await this.repository.lockProperty(propertyId, tx);
      const changes = await apply(
        tx,
        await this.view(actor.company.id, propertyId, tx),
      );
      if (changes.length) {
        await this.audit.record(
          {
            actor: { type: 'STAFF', id: actor.id },
            action,
            entity: { type: 'property', id: propertyId },
            companyId: actor.company.id,
            details: auditDetails({
              actorRole: actor.role,
              propertyId,
              record: `Property settings: ${part}`,
              changes,
            }),
          },
          tx,
        );
      }
      return this.view(actor.company.id, propertyId, tx);
    });
  }

  private async view(
    companyId: string,
    propertyId: string,
    db?: Db,
  ): Promise<PropertyMediaView> {
    const rows = await this.repository.listForProperty(
      companyId,
      propertyId,
      db,
    );
    const logo = rows.find((row) => row.kind === 'LOGO');
    const images = rows.filter((row) => row.kind === 'IMAGE');
    return {
      logoUrl: logo ? mediaUrl(logo.id) : null,
      images: images.map((image) => ({
        id: image.id,
        url: mediaUrl(image.id),
        caption: image.caption,
      })),
      coverImageId: images.find((image) => image.isCover)?.id ?? null,
    };
  }
}
