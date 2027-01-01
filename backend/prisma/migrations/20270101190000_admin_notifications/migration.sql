-- Admin notifications: system (in-app) notifications for the platform team
-- (the admin console bell). One row per event, shown to every admin; an
-- admin's read state is a receipt.

-- CreateTable
CREATE TABLE "admin_notifications" (
    "id" UUID NOT NULL,
    "kind" VARCHAR(40) NOT NULL,
    "severity" "notification_severity" NOT NULL,
    "title" VARCHAR(80) NOT NULL,
    "message" VARCHAR(400) NOT NULL,
    "action_label" VARCHAR(40),
    "action_href" VARCHAR(300),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_notification_receipts" (
    "notification_id" UUID NOT NULL,
    "admin_id" UUID NOT NULL,
    "read_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_notification_receipts_pkey" PRIMARY KEY ("notification_id","admin_id")
);

-- CreateIndex
CREATE INDEX "admin_notifications_created_at_idx" ON "admin_notifications"("created_at");

-- CreateIndex
CREATE INDEX "admin_notification_receipts_admin_id_idx" ON "admin_notification_receipts"("admin_id");

-- AddForeignKey
ALTER TABLE "admin_notification_receipts" ADD CONSTRAINT "admin_notification_receipts_notification_id_fkey" FOREIGN KEY ("notification_id") REFERENCES "admin_notifications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_notification_receipts" ADD CONSTRAINT "admin_notification_receipts_admin_id_fkey" FOREIGN KEY ("admin_id") REFERENCES "platform_admins"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Rules the Prisma schema can't express: a link has both its label and its target.
ALTER TABLE "admin_notifications"
  ADD CONSTRAINT "admin_notifications_action_check" CHECK (("action_label" IS NULL) = ("action_href" IS NULL));
