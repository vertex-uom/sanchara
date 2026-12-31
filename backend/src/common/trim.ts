import { Transform } from 'class-transformer';

// Trims text before it is validated. PostgreSQL can't store the NUL character, so it is dropped.
export const Trim = () =>
  Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.replaceAll('\0', '').trim() : value));
