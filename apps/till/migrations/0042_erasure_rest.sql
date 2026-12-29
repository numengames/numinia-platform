-- What 0035 left behind of an erased person (2026-12-22): the log lines about
-- the AIs that go with them, and their part in the register of blocks.
--
-- 0001 to 0041 are applied to the live database and never edited. Both
-- triggers act only inside the statement that consumes an erasure request.

-- The log of an organization keeps the act and its time, not the AI's name.
CREATE TRIGGER erase_agent_log BEFORE DELETE ON team_agents
WHEN EXISTS (SELECT 1 FROM personal_erasure_requests
             WHERE alias IS NOT NULL AND wallet=OLD.responsible_wallet)
BEGIN
  UPDATE team_log SET subject=NULL,detail=NULL
    WHERE account_id=OLD.account_id AND subject=OLD.agent_id AND substr(act,1,6)='agent-';
END;

-- A block outlives the erasure: the person's digest stays, and the reason with
-- it while the block stands. Whoever decided one leaves without a trace. The
-- revision moves: the offline recovery refuses two decisions with the same one.
-- A replay sets no `delivery_hash`: recovery reconciles this register itself.
CREATE TRIGGER erase_block_identity AFTER DELETE ON personal_erasure_requests
WHEN OLD.alias IS NOT NULL AND OLD.delivery_hash IS NOT NULL
BEGIN
  UPDATE account_blocks SET reason='redacted',revision=revision+1
    WHERE wallet_hash=OLD.delivery_hash AND blocked=0;
  UPDATE account_blocks SET actor_hash=lower(hex(randomblob(32))),revision=revision+1
    WHERE actor_hash=OLD.delivery_hash;
END;
