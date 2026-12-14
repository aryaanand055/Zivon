-- CreateEnum
CREATE TYPE "SessionStatus" AS ENUM ('open', 'closed', 'voided');

-- CreateEnum
CREATE TYPE "SessionSource" AS ENUM ('scan', 'manual');

-- CreateEnum
CREATE TYPE "CloseSource" AS ENUM ('scan', 'manual', 'system_autoclose');

-- CreateEnum
CREATE TYPE "UseSource" AS ENUM ('scan', 'manual');

-- CreateTable
CREATE TABLE "device" (
    "id" UUID NOT NULL,
    "serial_number" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "last_seen_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "device_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "raw_scan_event" (
    "id" UUID NOT NULL,
    "device_id" UUID NOT NULL,
    "device_user_id" TEXT NOT NULL,
    "scanned_at" TIMESTAMP(3) NOT NULL,
    "verify_type" TEXT NOT NULL,
    "raw_payload" TEXT NOT NULL,
    "event_key" TEXT NOT NULL,
    "received_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processed_at" TIMESTAMP(3),
    "process_result" TEXT,

    CONSTRAINT "raw_scan_event_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_session" (
    "id" UUID NOT NULL,
    "person_id" UUID NOT NULL,
    "check_in_at" TIMESTAMP(3) NOT NULL,
    "check_out_at" TIMESTAMP(3),
    "source" "SessionSource" NOT NULL,
    "close_source" "CloseSource",
    "day" DATE NOT NULL,
    "is_first_of_day" BOOLEAN NOT NULL DEFAULT true,
    "reward_eligible" BOOLEAN NOT NULL DEFAULT false,
    "flags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "reviewed_by" UUID,
    "reviewed_at" TIMESTAMP(3),
    "review_note" TEXT,
    "status" "SessionStatus" NOT NULL DEFAULT 'open',
    "raw_scan_event_id" UUID,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "attendance_session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "session_use" (
    "id" UUID NOT NULL,
    "subscription_id" UUID NOT NULL,
    "used_on" DATE NOT NULL,
    "source" "UseSource" NOT NULL,
    "staff_id" UUID,
    "attendance_session_id" UUID,
    "voided_at" TIMESTAMP(3),
    "voided_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "session_use_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "device_serial_number_key" ON "device"("serial_number");

-- CreateIndex
CREATE UNIQUE INDEX "raw_scan_event_event_key_key" ON "raw_scan_event"("event_key");

-- CreateIndex
CREATE INDEX "raw_scan_event_processed_at_idx" ON "raw_scan_event"("processed_at");

-- CreateIndex
CREATE INDEX "raw_scan_event_device_user_id_scanned_at_idx" ON "raw_scan_event"("device_user_id", "scanned_at");

-- CreateIndex
CREATE INDEX "attendance_session_person_id_day_idx" ON "attendance_session"("person_id", "day");

-- CreateIndex
CREATE INDEX "attendance_session_day_idx" ON "attendance_session"("day");

-- CreateIndex
CREATE INDEX "attendance_session_status_idx" ON "attendance_session"("status");

-- CreateIndex
CREATE INDEX "session_use_subscription_id_idx" ON "session_use"("subscription_id");

-- CreateIndex
CREATE INDEX "session_use_attendance_session_id_idx" ON "session_use"("attendance_session_id");

-- AddForeignKey
ALTER TABLE "raw_scan_event" ADD CONSTRAINT "raw_scan_event_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "device"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_session" ADD CONSTRAINT "attendance_session_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "person"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_session" ADD CONSTRAINT "attendance_session_raw_scan_event_id_fkey" FOREIGN KEY ("raw_scan_event_id") REFERENCES "raw_scan_event"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session_use" ADD CONSTRAINT "session_use_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "subscription"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session_use" ADD CONSTRAINT "session_use_attendance_session_id_fkey" FOREIGN KEY ("attendance_session_id") REFERENCES "attendance_session"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- At most one open session per person.
CREATE UNIQUE INDEX "attendance_session_one_open_per_person" ON "attendance_session" ("person_id") WHERE "status" = 'open';

-- At most one live session deduction per membership per day (voided rows don't count).
CREATE UNIQUE INDEX "session_use_one_per_day" ON "session_use" ("subscription_id", "used_on") WHERE "voided_at" IS NULL;
