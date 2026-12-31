import { Prisma } from '../../generated/prisma/client.js';

// PostgreSQL refused a duplicate value (a unique index).
export function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}
