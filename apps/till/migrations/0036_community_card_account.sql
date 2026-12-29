-- The older team of a community (2026-12-19): a community's file may name a
-- team other than the account the till derives from its id. The face and the
-- logo are written through the community's own account only, so the till
-- records here, once and only at the house's word, the older team it should
-- accept for that community. NULL: the derived account alone.
--
-- 0001 to 0035 are applied to the live database and never edited. The Worker
-- still running during the deploy never reads this column.

ALTER TABLE community_cards ADD COLUMN account_id TEXT CHECK (
  account_id IS NULL OR (length(account_id) BETWEEN 1 AND 64)
);
