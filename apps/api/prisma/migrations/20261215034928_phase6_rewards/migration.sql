-- CreateEnum
CREATE TYPE "LedgerKind" AS ENUM ('xp', 'coin');

-- CreateTable
CREATE TABLE "reward_ledger" (
    "id" UUID NOT NULL,
    "person_id" UUID NOT NULL,
    "kind" "LedgerKind" NOT NULL,
    "amount" INTEGER NOT NULL,
    "key" TEXT NOT NULL,
    "reason_code" TEXT NOT NULL,
    "note" TEXT,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reward_ledger_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reward_rule" (
    "code" TEXT NOT NULL,
    "xp" INTEGER NOT NULL DEFAULT 0,
    "coins" INTEGER NOT NULL DEFAULT 0,
    "config_json" JSONB,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "reward_rule_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "member_stats" (
    "person_id" UUID NOT NULL,
    "xp_total" INTEGER NOT NULL DEFAULT 0,
    "level" INTEGER NOT NULL DEFAULT 1,
    "coin_balance" INTEGER NOT NULL DEFAULT 0,
    "current_streak_weeks" INTEGER NOT NULL DEFAULT 0,
    "longest_streak_weeks" INTEGER NOT NULL DEFAULT 0,
    "visit_total" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "member_stats_pkey" PRIMARY KEY ("person_id")
);

-- CreateTable
CREATE TABLE "achievement" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "rule_type" TEXT NOT NULL,
    "threshold" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "achievement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "member_achievement" (
    "person_id" UUID NOT NULL,
    "achievement_id" UUID NOT NULL,
    "achieved_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "member_achievement_pkey" PRIMARY KEY ("person_id","achievement_id")
);

-- CreateTable
CREATE TABLE "character" (
    "person_id" UUID NOT NULL,
    "appearance_json" JSONB NOT NULL,
    "equipped_json" JSONB NOT NULL DEFAULT '{}',
    "entrance" TEXT NOT NULL DEFAULT 'walk',
    "exit" TEXT NOT NULL DEFAULT 'walk',
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "character_pkey" PRIMARY KEY ("person_id")
);

-- CreateTable
CREATE TABLE "catalog_item" (
    "id" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "payload_json" JSONB NOT NULL,
    "coin_price" INTEGER NOT NULL DEFAULT 0,
    "min_level" INTEGER,
    "stock_limit" INTEGER,
    "stock_sold" INTEGER NOT NULL DEFAULT 0,
    "gating_json" JSONB,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "catalog_item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inventory_item" (
    "person_id" UUID NOT NULL,
    "item_id" UUID NOT NULL,
    "acquired_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "source" TEXT NOT NULL DEFAULT 'purchase',

    CONSTRAINT "inventory_item_pkey" PRIMARY KEY ("person_id","item_id")
);

-- CreateTable
CREATE TABLE "store_purchase" (
    "id" UUID NOT NULL,
    "person_id" UUID NOT NULL,
    "item_id" UUID NOT NULL,
    "coins" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "store_purchase_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "reward_ledger_person_id_kind_idx" ON "reward_ledger"("person_id", "kind");

-- CreateIndex
CREATE INDEX "reward_ledger_person_id_key_idx" ON "reward_ledger"("person_id", "key");

-- CreateIndex
CREATE UNIQUE INDEX "achievement_code_key" ON "achievement"("code");

-- CreateIndex
CREATE INDEX "store_purchase_person_id_idx" ON "store_purchase"("person_id");

-- AddForeignKey
ALTER TABLE "reward_ledger" ADD CONSTRAINT "reward_ledger_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "person"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "member_stats" ADD CONSTRAINT "member_stats_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "person"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "member_achievement" ADD CONSTRAINT "member_achievement_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "person"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "member_achievement" ADD CONSTRAINT "member_achievement_achievement_id_fkey" FOREIGN KEY ("achievement_id") REFERENCES "achievement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "character" ADD CONSTRAINT "character_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "person"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_item" ADD CONSTRAINT "inventory_item_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "person"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_item" ADD CONSTRAINT "inventory_item_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "catalog_item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "store_purchase" ADD CONSTRAINT "store_purchase_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "person"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "store_purchase" ADD CONSTRAINT "store_purchase_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "catalog_item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
