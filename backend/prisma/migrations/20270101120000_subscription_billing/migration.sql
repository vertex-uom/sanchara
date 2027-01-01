-- Subscription billing: a free trial and paid time per subscription, and the
-- payments a platform admin records. Existing subscriptions keep no end date
-- (trial_ends_on and paid_until stay null), so nobody is locked out by this.

-- AlterTable
ALTER TABLE "subscriptions" ADD COLUMN     "paid_until" DATE,
ADD COLUMN     "trial_days" SMALLINT NOT NULL DEFAULT 14,
ADD COLUMN     "trial_ends_on" DATE;

-- CreateTable
CREATE TABLE "subscription_invoices" (
    "id" UUID NOT NULL,
    "sequence" SERIAL NOT NULL,
    "company_id" UUID NOT NULL,
    "subscription_id" UUID NOT NULL,
    "period_start" DATE NOT NULL,
    "period_end" DATE NOT NULL,
    "months" SMALLINT NOT NULL,
    "amount_minor" INTEGER NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "note" VARCHAR(200),
    "recorded_by_id" UUID,
    "paid_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "subscription_invoices_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "subscription_invoices_sequence_key" ON "subscription_invoices"("sequence");

-- CreateIndex
CREATE INDEX "subscription_invoices_company_id_paid_at_idx" ON "subscription_invoices"("company_id", "paid_at");

-- CreateIndex
CREATE INDEX "subscription_invoices_subscription_id_idx" ON "subscription_invoices"("subscription_id");

-- CreateIndex
CREATE INDEX "subscription_invoices_recorded_by_id_idx" ON "subscription_invoices"("recorded_by_id");

-- AddForeignKey
ALTER TABLE "subscription_invoices" ADD CONSTRAINT "subscription_invoices_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscription_invoices" ADD CONSTRAINT "subscription_invoices_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "subscriptions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscription_invoices" ADD CONSTRAINT "subscription_invoices_recorded_by_id_fkey" FOREIGN KEY ("recorded_by_id") REFERENCES "platform_admins"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Rules the Prisma schema can't express.
ALTER TABLE "subscriptions"
  ADD CONSTRAINT "subscriptions_trial_days_check" CHECK ("trial_days" BETWEEN 0 AND 365);

ALTER TABLE "subscription_invoices"
  ADD CONSTRAINT "subscription_invoices_months_check" CHECK ("months" BETWEEN 1 AND 36),
  ADD CONSTRAINT "subscription_invoices_amount_check" CHECK ("amount_minor" >= 0),
  ADD CONSTRAINT "subscription_invoices_period_check" CHECK ("period_end" >= "period_start");
