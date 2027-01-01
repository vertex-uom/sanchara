-- CreateEnum
CREATE TYPE "package_status" AS ENUM ('ACTIVE', 'DRAFT');

-- CreateEnum
CREATE TYPE "package_theme" AS ENUM ('SURF', 'WELLNESS', 'HILL_COUNTRY', 'GENERAL');

-- CreateEnum
CREATE TYPE "package_item_kind" AS ENUM ('ROOM', 'MEAL', 'TRANSFER', 'ACTIVITY');

-- CreateEnum
CREATE TYPE "package_payment" AS ENUM ('ONLINE', 'PROPERTY');

-- CreateTable
CREATE TABLE "packages" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "tagline" VARCHAR(140) NOT NULL DEFAULT '',
    "theme" "package_theme" NOT NULL,
    "status" "package_status" NOT NULL DEFAULT 'DRAFT',
    "nights" SMALLINT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "packages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "package_days" (
    "id" UUID NOT NULL,
    "package_id" UUID NOT NULL,
    "position" SMALLINT NOT NULL,
    "title" VARCHAR(40) NOT NULL,
    "note" VARCHAR(60) NOT NULL DEFAULT '',

    CONSTRAINT "package_days_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "package_items" (
    "id" UUID NOT NULL,
    "day_id" UUID NOT NULL,
    "position" SMALLINT NOT NULL,
    "kind" "package_item_kind" NOT NULL,
    "name" VARCHAR(60) NOT NULL,
    "description" VARCHAR(100) NOT NULL DEFAULT '',
    "payment" "package_payment" NOT NULL,
    "price_minor" INTEGER,

    CONSTRAINT "package_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "packages_company_id_idx" ON "packages"("company_id");

-- CreateIndex
CREATE INDEX "packages_property_id_status_idx" ON "packages"("property_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "package_days_package_id_position_key" ON "package_days"("package_id", "position");

-- CreateIndex
CREATE UNIQUE INDEX "package_items_day_id_position_key" ON "package_items"("day_id", "position");

-- AddForeignKey
ALTER TABLE "packages" ADD CONSTRAINT "packages_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "package_days" ADD CONSTRAINT "package_days_package_id_fkey" FOREIGN KEY ("package_id") REFERENCES "packages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "package_items" ADD CONSTRAINT "package_items_day_id_fkey" FOREIGN KEY ("day_id") REFERENCES "package_days"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Not expressible in schema.prisma.
ALTER TABLE "packages" ADD CONSTRAINT "packages_nights_check" CHECK ("nights" BETWEEN 1 AND 30);
-- A price exactly when the item is paid online, and never zero or negative.
ALTER TABLE "package_items" ADD CONSTRAINT "package_items_price_check" CHECK (
    ("payment" = 'ONLINE' AND "price_minor" > 0) OR ("payment" = 'PROPERTY' AND "price_minor" IS NULL)
);
