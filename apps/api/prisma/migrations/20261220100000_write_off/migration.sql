-- A membership balance the studio will never collect.
ALTER TABLE "subscription" ADD COLUMN "written_off_paise" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "subscription" ADD COLUMN "written_off_at" TIMESTAMP(3);
ALTER TABLE "subscription" ADD COLUMN "written_off_reason" TEXT;
