-- Names show on the virtual gym screen unless the member turns it off.
-- Nobody had chosen yet (all rows were still the old default), so existing members are switched on too.
ALTER TABLE "member" ALTER COLUMN "show_name_on_screen" SET DEFAULT true;
UPDATE "member" SET "show_name_on_screen" = true WHERE "show_name_on_screen" = false;
