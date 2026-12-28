// Uploaded images, checked by their first bytes rather than the name or the
// type the browser claims. Same rules as the Back Office (features/properties/config.ts).

export type ImageType = 'image/png' | 'image/jpeg' | 'image/webp';

export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
export const LOGO_TYPES: readonly ImageType[] = ['image/png', 'image/jpeg'];
export const PHOTO_TYPES: readonly ImageType[] = [
  'image/png',
  'image/jpeg',
  'image/webp',
];
// TODO(confirm): v8 has not set the gallery size; same as the Back Office.
export const MAX_PHOTOS = 20;

// What multer hands over for one uploaded file (memory storage).
export type UploadedImage = { buffer: Buffer; size: number; mimetype: string };

const startsWith = (data: Buffer, bytes: number[], offset = 0) =>
  bytes.every((byte, index) => data[offset + index] === byte);

// The real type of an image file, or null when it isn't a PNG, JPEG or WebP.
export function detectImageType(data: Buffer): ImageType | null {
  if (startsWith(data, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    return 'image/png';
  if (startsWith(data, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  // "RIFF" .... "WEBP"
  if (
    startsWith(data, [0x52, 0x49, 0x46, 0x46]) &&
    startsWith(data, [0x57, 0x45, 0x42, 0x50], 8)
  )
    return 'image/webp';
  return null;
}
