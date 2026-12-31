import { Prisma } from '../../generated/prisma/client.js';

// PostgreSQL refused a duplicate value (a unique index).
export function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

// PostgreSQL refused a link to a missing row, or deleting a row others still use.
export function isForeignKeyViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003';
}

// The row to update is gone (someone deleted it a moment ago).
export function isMissingRow(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025';
}

// PostgreSQL's code for "breaks an exclusion constraint": here, overlapping dates.
const EXCLUSION_VIOLATION = '23P01';

// PostgreSQL refused dates that overlap another row for the same room.
export function isOverlapViolation(error: unknown): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return false;
  const adapterError = error.meta?.['driverAdapterError'] as { cause?: { originalCode?: string } } | undefined;
  return adapterError?.cause?.originalCode === EXCLUSION_VIOLATION;
}
