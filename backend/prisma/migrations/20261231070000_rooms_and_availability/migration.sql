-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "unavailable_type" AS ENUM ('block');

-- CreateEnum
CREATE TYPE "block_reason" AS ENUM ('maintenance', 'closure', 'other');

-- CreateTable
CREATE TABLE "companies" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" VARCHAR(120) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "companies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "properties" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id" UUID NOT NULL,
    "slug" VARCHAR(80) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "properties_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "room_types" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "property_id" UUID NOT NULL,
    "name" VARCHAR(50) NOT NULL,
    "description" VARCHAR(120),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "room_types_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rooms" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "property_id" UUID NOT NULL,
    "room_type_id" UUID NOT NULL,
    "name" VARCHAR(50) NOT NULL,
    "max_guests" SMALLINT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "photo_url" VARCHAR(500),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rooms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "unavailable_rooms" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "room_id" UUID NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "type" "unavailable_type" NOT NULL DEFAULT 'block',
    "reason" "block_reason",
    "notes" VARCHAR(200),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "unavailable_rooms_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "properties_slug_key" ON "properties"("slug");

-- CreateIndex
CREATE INDEX "properties_company_id_idx" ON "properties"("company_id");

-- CreateIndex
CREATE INDEX "room_types_property_id_idx" ON "room_types"("property_id");

-- CreateIndex
CREATE UNIQUE INDEX "room_types_id_property_id_key" ON "room_types"("id", "property_id");

-- CreateIndex
CREATE INDEX "rooms_property_id_idx" ON "rooms"("property_id");

-- CreateIndex
CREATE INDEX "rooms_room_type_id_property_id_idx" ON "rooms"("room_type_id", "property_id");

-- CreateIndex
CREATE INDEX "unavailable_rooms_room_id_start_date_idx" ON "unavailable_rooms"("room_id", "start_date");

-- AddForeignKey
ALTER TABLE "properties" ADD CONSTRAINT "properties_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "room_types" ADD CONSTRAINT "room_types_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rooms" ADD CONSTRAINT "rooms_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rooms" ADD CONSTRAINT "rooms_room_type_id_property_id_fkey" FOREIGN KEY ("room_type_id", "property_id") REFERENCES "room_types"("id", "property_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "unavailable_rooms" ADD CONSTRAINT "unavailable_rooms_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "rooms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ---------------------------------------------------------------------------
-- Hand-written rules that the Prisma schema can't describe
-- ---------------------------------------------------------------------------

-- Names are unique within a property, ignoring case and outer spaces.
CREATE UNIQUE INDEX "room_types_property_name_key" ON "room_types" ("property_id", lower(btrim("name")));
CREATE UNIQUE INDEX "rooms_property_name_key" ON "rooms" ("property_id", lower(btrim("name")));

ALTER TABLE "rooms" ADD CONSTRAINT "rooms_max_guests_check" CHECK ("max_guests" BETWEEN 1 AND 20);

ALTER TABLE "unavailable_rooms"
  ADD CONSTRAINT "unavailable_rooms_dates_check" CHECK ("end_date" >= "start_date"),
  ADD CONSTRAINT "unavailable_rooms_block_reason_check" CHECK ("type" <> 'block' OR "reason" IS NOT NULL);

-- The overlap rule: two rows for the same room may never share a date.
-- '[]' means the start and end dates are both included. btree_gist lets the
-- rule compare room_id with "=" next to the date range.
CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE "unavailable_rooms" ADD CONSTRAINT "unavailable_rooms_no_overlap"
  EXCLUDE USING gist ("room_id" WITH =, daterange("start_date", "end_date", '[]') WITH &&);

-- Active rooms with nothing covering today (Sri Lanka time). A view stores no
-- data; it is worked out each time it is read.
CREATE VIEW "available_rooms" AS
SELECT r."id", r."property_id", r."room_type_id", r."name", r."max_guests", r."photo_url"
FROM "rooms" r
WHERE r."is_active"
  AND NOT EXISTS (
    SELECT 1
    FROM "unavailable_rooms" u
    WHERE u."room_id" = r."id"
      AND (now() AT TIME ZONE 'Asia/Colombo')::date BETWEEN u."start_date" AND u."end_date"
  );
