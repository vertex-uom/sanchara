-- CreateEnum
CREATE TYPE "invoice_status" AS ENUM ('PAID', 'DUE', 'FAILED');

-- AlterTable
ALTER TABLE "plans" ADD COLUMN     "has_audit_trail" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "has_multi_property" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "has_reports" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "has_website" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "has_whatsapp" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "property_limit" SMALLINT,
ADD COLUMN     "unit_limit" SMALLINT,
ADD COLUMN     "whatsapp_limit" INTEGER;

-- AlterTable
ALTER TABLE "subscriptions" ADD COLUMN     "cancelled_at" TIMESTAMPTZ(3),
ADD COLUMN     "scheduled_plan_id" SMALLINT,
ADD COLUMN     "trial_ends_on" DATE;

-- CreateTable
CREATE TABLE "invoices" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "number" VARCHAR(20) NOT NULL,
    "issued_on" DATE NOT NULL,
    "description" VARCHAR(120) NOT NULL,
    "amount_minor" INTEGER NOT NULL,
    "tax_minor" INTEGER,
    "total_minor" INTEGER NOT NULL,
    "currency" CHAR(3) NOT NULL DEFAULT 'LKR',
    "status" "invoice_status" NOT NULL DEFAULT 'DUE',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "invoices_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "invoices_number_key" ON "invoices"("number");

-- CreateIndex
CREATE INDEX "invoices_company_id_issued_on_idx" ON "invoices"("company_id", "issued_on");

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_scheduled_plan_id_fkey" FOREIGN KEY ("scheduled_plan_id") REFERENCES "plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- PLACEHOLDER: plan limits and features are open in v8. Starter is the smaller
-- plan (one property, no reports or WhatsApp); Standard has 1,000 WhatsApp
-- messages a month (design); Pro has everything and no limits.
UPDATE "plans" SET "property_limit" = 1, "has_reports" = false, "has_whatsapp" = false, "has_multi_property" = false WHERE "code" = 'STARTER';
UPDATE "plans" SET "whatsapp_limit" = 1000 WHERE "code" = 'STANDARD';

ALTER TABLE "plans" ADD CONSTRAINT "plans_limits_check" CHECK (
    ("property_limit" IS NULL OR "property_limit" >= 1) AND ("unit_limit" IS NULL OR "unit_limit" >= 1) AND ("whatsapp_limit" IS NULL OR "whatsapp_limit" >= 0)
);
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_amounts_check" CHECK ("amount_minor" >= 0 AND ("tax_minor" IS NULL OR "tax_minor" >= 0) AND "total_minor" >= 0);
