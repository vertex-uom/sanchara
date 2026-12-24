-- CreateEnum
CREATE TYPE "media_kind" AS ENUM ('LOGO', 'IMAGE');

-- CreateTable
CREATE TABLE "property_media" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "kind" "media_kind" NOT NULL,
    "content_type" VARCHAR(20) NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "data" BYTEA NOT NULL,
    "caption" VARCHAR(120) NOT NULL DEFAULT '',
    "position" SMALLINT NOT NULL DEFAULT 0,
    "is_cover" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "property_media_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "property_media_property_id_kind_position_idx" ON "property_media"("property_id", "kind", "position");

-- CreateIndex
CREATE INDEX "property_media_company_id_idx" ON "property_media"("company_id");

-- AddForeignKey
ALTER TABLE "property_media" ADD CONSTRAINT "property_media_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Not expressible in schema.prisma: one logo and one cover photo per property,
-- only photos can be the cover, and files are at most 2 MB.
CREATE UNIQUE INDEX "property_media_one_logo_key" ON "property_media"("property_id") WHERE "kind" = 'LOGO';
CREATE UNIQUE INDEX "property_media_one_cover_key" ON "property_media"("property_id") WHERE "is_cover";
ALTER TABLE "property_media" ADD CONSTRAINT "property_media_cover_check" CHECK (NOT "is_cover" OR "kind" = 'IMAGE');
ALTER TABLE "property_media" ADD CONSTRAINT "property_media_size_check" CHECK ("size_bytes" BETWEEN 1 AND 2097152 AND "size_bytes" = octet_length("data"));
