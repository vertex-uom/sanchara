-- CreateTable
CREATE TABLE "seasons" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "name" VARCHAR(60) NOT NULL,
    "starts_on" DATE NOT NULL,
    "ends_on" DATE NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "seasons_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "seasons_company_id_idx" ON "seasons"("company_id");

-- CreateIndex
CREATE INDEX "seasons_property_id_starts_on_idx" ON "seasons"("property_id", "starts_on");

-- CreateIndex
CREATE UNIQUE INDEX "seasons_property_id_name_key" ON "seasons"("property_id", "name");

-- AddForeignKey
ALTER TABLE "seasons" ADD CONSTRAINT "seasons_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seasons" ADD CONSTRAINT "seasons_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Not expressible in schema.prisma: a season ends on or after the day it starts.
ALTER TABLE "seasons" ADD CONSTRAINT "seasons_dates_check" CHECK ("ends_on" >= "starts_on");
