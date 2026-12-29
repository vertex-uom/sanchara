-- CreateEnum
CREATE TYPE "guest_residency" AS ENUM ('RESIDENT', 'NON_RESIDENT');

-- AlterTable
ALTER TABLE "guests" ADD COLUMN     "residency" "guest_residency",
ADD COLUMN     "whatsapp" VARCHAR(16);

-- The API validates the same rule; this keeps the data sane whatever writes it.
ALTER TABLE "guests" ADD CONSTRAINT "guests_whatsapp_e164_check" CHECK ("whatsapp" ~ '^\+[1-9][0-9]{7,14}$');
