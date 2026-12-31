import { ValidateBy, type ValidationOptions } from 'class-validator';

// Dates without a time are "YYYY-MM-DD" text everywhere except at the database,
// where Prisma uses midnight UTC. Text in this form compares in calendar order.
const DAY_MS = 24 * 60 * 60 * 1000;

export function toDbDate(day: string): Date {
  return new Date(`${day}T00:00:00Z`);
}

export function fromDbDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDays(day: string, days: number): string {
  return fromDbDate(new Date(toDbDate(day).getTime() + days * DAY_MS));
}

// Today in Sri Lanka, wherever the server runs.
export function todayInColombo(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Colombo' }).format(new Date());
}

// A real calendar date from the year 2000 on (so not "2027-02-30").
export function isDateOnly(value: unknown): value is string {
  if (typeof value !== 'string' || !/^2\d{3}-\d{2}-\d{2}$/.test(value)) return false;
  const date = toDbDate(value);
  return !Number.isNaN(date.getTime()) && fromDbDate(date) === value;
}

export const IsDateOnly = (options?: ValidationOptions) =>
  ValidateBy({ name: 'isDateOnly', validator: { validate: isDateOnly } }, options);
