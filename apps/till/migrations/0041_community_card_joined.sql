-- The day a community joined (D-142, 2026-12-21): a community the house
-- creates from numinia.com has its anniversary on the day its card was first
-- saved, as a community of the register has it on the day its file names.
-- `created_at` is written once, when the card is first inserted, and a later
-- save never changes it; `edited_at` keeps moving with every save.
--
-- 0001 to 0040 are applied to the live database and never edited. The Worker
-- still running during the deploy never reads this column, and a card it
-- inserts in that window keeps NULL here: the till then reads the day of its
-- `edited_at`, as it does for every card saved before this migration.

ALTER TABLE community_cards ADD COLUMN created_at TEXT CHECK (
  created_at IS NULL OR strftime('%Y-%m-%dT%H:%M:%fZ', created_at) IS created_at
);

UPDATE community_cards SET created_at = edited_at WHERE created_at IS NULL;
