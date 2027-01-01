-- CreateEnum
CREATE TYPE "residency" AS ENUM ('RESIDENT', 'NON_RESIDENT');

-- CreateTable
CREATE TABLE "rate_plans" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "name" VARCHAR(60) NOT NULL,
    "description" VARCHAR(160) NOT NULL DEFAULT '',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "rate_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rate_cards" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "rate_plan_id" UUID NOT NULL,
    "residency" "residency" NOT NULL,
    "room_type_key" VARCHAR(64) NOT NULL,
    "season_id" UUID,
    "column_key" VARCHAR(64) NOT NULL,
    "amount_minor" INTEGER NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "rate_cards_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rate_books" (
    "property_id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "rate_books_pkey" PRIMARY KEY ("property_id")
);

-- CreateIndex
CREATE INDEX "rate_plans_company_id_idx" ON "rate_plans"("company_id");

-- CreateIndex
CREATE UNIQUE INDEX "rate_plans_property_id_name_key" ON "rate_plans"("property_id", "name");

-- CreateIndex
CREATE INDEX "rate_cards_property_id_idx" ON "rate_cards"("property_id");

-- CreateIndex
CREATE INDEX "rate_cards_season_id_idx" ON "rate_cards"("season_id");

-- CreateIndex
CREATE UNIQUE INDEX "rate_cards_rate_plan_id_residency_room_type_key_column_key_key" ON "rate_cards"("rate_plan_id", "residency", "room_type_key", "column_key");

-- CreateIndex
CREATE INDEX "rate_books_company_id_idx" ON "rate_books"("company_id");

-- AddForeignKey
ALTER TABLE "rate_plans" ADD CONSTRAINT "rate_plans_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rate_cards" ADD CONSTRAINT "rate_cards_rate_plan_id_fkey" FOREIGN KEY ("rate_plan_id") REFERENCES "rate_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rate_cards" ADD CONSTRAINT "rate_cards_season_id_fkey" FOREIGN KEY ("season_id") REFERENCES "seasons"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rate_books" ADD CONSTRAINT "rate_books_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Not expressible in schema.prisma: prices are never negative, and the column
-- key always matches the season ("base" when there is none).
ALTER TABLE "rate_cards" ADD CONSTRAINT "rate_cards_amount_check" CHECK ("amount_minor" >= 0);
ALTER TABLE "rate_cards" ADD CONSTRAINT "rate_cards_column_check" CHECK (
    ("season_id" IS NULL AND "column_key" = 'base') OR ("season_id" IS NOT NULL AND "column_key" = "season_id"::text)
);
