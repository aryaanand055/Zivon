-- Rewards are XP only now. Cosmetics and animations unlock by level instead of being bought with coins.
-- Data only: no column is dropped, so old coin history, purchases and owned items stay exactly as they were.
-- An item's old coin price decides its unlock level (same tiers as levelForPrice in catalog.seed.ts);
-- an item that already had a higher minimum level keeps that one.
UPDATE "catalog_item"
SET "min_level" = GREATEST(
  COALESCE("min_level", 0),
  CASE WHEN "coin_price" <= 0 THEN 0 WHEN "coin_price" <= 100 THEN 2 WHEN "coin_price" <= 200 THEN 3 WHEN "coin_price" <= 300 THEN 4
       WHEN "coin_price" <= 400 THEN 5 WHEN "coin_price" <= 500 THEN 6 WHEN "coin_price" <= 800 THEN 8 ELSE 10 END)
WHERE "is_default" = false AND "coin_price" > 0;
-- Stock limits no longer apply (nothing is sold).
UPDATE "catalog_item" SET "stock_limit" = NULL;
