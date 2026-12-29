-- The restore epoch of an agent's token (2026-12-19). `RESTORE_EPOCH` lives in
-- the Worker's environment, outside this database: the recovery procedure
-- raises it after restoring a copy, and a token made under an earlier epoch
-- stops being found. Each token is stamped with the epoch it was made under.
--
-- 0001 to 0036 are applied to the live database and never edited. The Worker
-- still running during the deploy never reads this column; every row that
-- exists starts at epoch 0, which is the default epoch, so nothing changes
-- until the variable is raised.

ALTER TABLE team_agents ADD COLUMN token_epoch INTEGER NOT NULL DEFAULT 0 CHECK (token_epoch >= 0);
