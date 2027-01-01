-- Plan details shown in the admin console's Platform Configuration: who the
-- plan is for, its property and unit limits, and the reports it includes.
-- Shown only for now; nothing enforces them (the staff limit is enforced).

-- AlterTable
ALTER TABLE "plans" ADD COLUMN     "property_limit" SMALLINT,
ADD COLUMN     "reports" VARCHAR(60)[] DEFAULT ARRAY[]::VARCHAR(60)[],
ADD COLUMN     "tagline" VARCHAR(120) NOT NULL DEFAULT '',
ADD COLUMN     "unit_limit" SMALLINT;

-- PLACEHOLDER values from the admin design: plan limits and the reports per
-- plan are an open decision. Admins change the limits in the console.
UPDATE "plans" SET
  "tagline" = 'One guest house or villa, run by a small team.',
  "property_limit" = 1,
  "unit_limit" = 10,
  "reports" = ARRAY['Occupancy', 'Arrivals & departures']
WHERE "code" = 'STARTER';

UPDATE "plans" SET
  "tagline" = 'A few properties with managers and front desk.',
  "property_limit" = 3,
  "unit_limit" = 40,
  "reports" = ARRAY['Occupancy', 'Arrivals & departures', 'Revenue by rate plan', 'Taxes collected']
WHERE "code" = 'STANDARD';

UPDATE "plans" SET
  "tagline" = 'Multi-property operators who need everything.',
  "property_limit" = 10,
  "unit_limit" = 200,
  "reports" = ARRAY['Occupancy', 'Arrivals & departures', 'Revenue by rate plan', 'Taxes collected', 'Payments & refunds', 'Audit trail export']
WHERE "code" = 'PRO';

-- Rules the Prisma schema can't express.
ALTER TABLE "plans"
  ADD CONSTRAINT "plans_property_limit_check" CHECK ("property_limit" IS NULL OR "property_limit" >= 1),
  ADD CONSTRAINT "plans_unit_limit_check" CHECK ("unit_limit" IS NULL OR "unit_limit" >= 1);
