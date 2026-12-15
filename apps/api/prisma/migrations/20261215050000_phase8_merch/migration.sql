-- CreateEnum
CREATE TYPE "MerchOrderKind" AS ENUM ('coins', 'cash');

-- CreateEnum
CREATE TYPE "MerchOrderStatus" AS ENUM ('created', 'preparing', 'ready', 'collected', 'cancelled');

-- DropForeignKey
ALTER TABLE "payment" DROP CONSTRAINT "payment_subscription_id_fkey";

-- AlterTable
ALTER TABLE "payment" ADD COLUMN     "merch_order_id" UUID,
ALTER COLUMN "subscription_id" DROP NOT NULL;

-- CreateTable
CREATE TABLE "merch_product" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "merch_product_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "merch_variant" (
    "id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "sku" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "price_paise" INTEGER NOT NULL,
    "coin_price" INTEGER,
    "stock" INTEGER NOT NULL DEFAULT 0,
    "low_stock_at" INTEGER NOT NULL DEFAULT 3,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "merch_variant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "merch_stock_move" (
    "id" UUID NOT NULL,
    "variant_id" UUID NOT NULL,
    "delta" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "note" TEXT,
    "order_id" UUID,
    "staff_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "merch_stock_move_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "merch_order" (
    "id" UUID NOT NULL,
    "number" INTEGER NOT NULL,
    "person_id" UUID NOT NULL,
    "kind" "MerchOrderKind" NOT NULL,
    "status" "MerchOrderStatus" NOT NULL DEFAULT 'created',
    "coins" INTEGER NOT NULL DEFAULT 0,
    "total_paise" INTEGER NOT NULL DEFAULT 0,
    "note" TEXT,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ready_at" TIMESTAMP(3),
    "closed_at" TIMESTAMP(3),
    "cancel_reason" TEXT,

    CONSTRAINT "merch_order_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "merch_order_line" (
    "id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "variant_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "qty" INTEGER NOT NULL,
    "unit_paise" INTEGER NOT NULL,
    "unit_coins" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "merch_order_line_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "merch_variant_sku_key" ON "merch_variant"("sku");

-- CreateIndex
CREATE INDEX "merch_variant_product_id_idx" ON "merch_variant"("product_id");

-- CreateIndex
CREATE INDEX "merch_stock_move_variant_id_idx" ON "merch_stock_move"("variant_id");

-- CreateIndex
CREATE UNIQUE INDEX "merch_order_number_key" ON "merch_order"("number");

-- CreateIndex
CREATE INDEX "merch_order_person_id_idx" ON "merch_order"("person_id");

-- CreateIndex
CREATE INDEX "merch_order_status_idx" ON "merch_order"("status");

-- CreateIndex
CREATE INDEX "merch_order_line_order_id_idx" ON "merch_order_line"("order_id");

-- CreateIndex
CREATE UNIQUE INDEX "payment_merch_order_id_key" ON "payment"("merch_order_id");

-- AddForeignKey
ALTER TABLE "payment" ADD CONSTRAINT "payment_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "subscription"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment" ADD CONSTRAINT "payment_merch_order_id_fkey" FOREIGN KEY ("merch_order_id") REFERENCES "merch_order"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "merch_variant" ADD CONSTRAINT "merch_variant_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "merch_product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "merch_stock_move" ADD CONSTRAINT "merch_stock_move_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "merch_variant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "merch_order" ADD CONSTRAINT "merch_order_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "person"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "merch_order_line" ADD CONSTRAINT "merch_order_line_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "merch_order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "merch_order_line" ADD CONSTRAINT "merch_order_line_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "merch_variant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Stock can never go negative, and a payment belongs to exactly one thing.
ALTER TABLE "merch_variant" ADD CONSTRAINT "merch_variant_stock_nonneg" CHECK ("stock" >= 0);
ALTER TABLE "payment" ADD CONSTRAINT "payment_one_parent" CHECK (("subscription_id" IS NULL) <> ("merch_order_id" IS NULL));
