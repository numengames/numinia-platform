-- A world may belong to a person (2026-12-22): the same register and the same
-- doors. The owner is one account, an organization (`team_profiles`) or a
-- personal one (`account_wallets`), so the three world tables now reference
-- `accounts`. SQLite cannot change a foreign key, so they are rebuilt and every
-- row is copied, the log's `seq` included.
--
-- 0001 to 0042 are applied to the live database and never edited. The Worker
-- still running during the deploy reads the same names and columns; its reads
-- join `team_profiles`, so it cannot see (nor create) a personal owner.

CREATE TABLE world_placements_next (
  world_id TEXT NOT NULL PRIMARY KEY CHECK (
    length(world_id) BETWEEN 1 AND 63
    AND length(trim(world_id, 'abcdefghijklmnopqrstuvwxyz0123456789-')) = 0
    AND substr(world_id, 1, 1) <> '-' AND substr(world_id, -1, 1) <> '-'
    AND instr(world_id, '--') = 0
  ),
  account_id TEXT NOT NULL REFERENCES accounts (id),
  placed_by TEXT NOT NULL CHECK (
    length(placed_by) = 42 AND substr(placed_by, 1, 2) = '0x'
    AND length(trim(substr(placed_by, 3), '0123456789abcdef')) = 0
  ),
  placed_at TEXT NOT NULL CHECK (strftime('%Y-%m-%dT%H:%M:%fZ', placed_at) IS placed_at),
  private INTEGER NOT NULL DEFAULT 0 CHECK (private IN (0, 1))
) STRICT;

INSERT INTO world_placements_next (world_id, account_id, placed_by, placed_at, private)
  SELECT world_id, account_id, placed_by, placed_at, private FROM world_placements;

CREATE TABLE world_placement_log_next (
  seq INTEGER NOT NULL PRIMARY KEY,
  world_id TEXT NOT NULL,
  account_id TEXT NOT NULL REFERENCES accounts (id),
  -- The owner the world left, when it was placed before.
  from_account_id TEXT REFERENCES accounts (id),
  placed_by TEXT NOT NULL CHECK (
    length(placed_by) = 42 AND substr(placed_by, 1, 2) = '0x'
    AND length(trim(substr(placed_by, 3), '0123456789abcdef')) = 0
  ),
  placed_at TEXT NOT NULL CHECK (strftime('%Y-%m-%dT%H:%M:%fZ', placed_at) IS placed_at)
) STRICT;

INSERT INTO world_placement_log_next (seq, world_id, account_id, from_account_id, placed_by, placed_at)
  SELECT seq, world_id, account_id, from_account_id, placed_by, placed_at FROM world_placement_log;

CREATE TABLE world_privacy_log_next (
  seq INTEGER NOT NULL PRIMARY KEY,
  world_id TEXT NOT NULL REFERENCES world_placements_next (world_id),
  private INTEGER NOT NULL CHECK (private IN (0, 1)),
  changed_by TEXT NOT NULL CHECK (
    length(changed_by) = 42 AND substr(changed_by, 1, 2) = '0x'
    AND length(trim(substr(changed_by, 3), '0123456789abcdef')) = 0
  ),
  as_house INTEGER NOT NULL CHECK (as_house IN (0, 1)),
  changed_at TEXT NOT NULL CHECK (strftime('%Y-%m-%dT%H:%M:%fZ', changed_at) IS changed_at)
) STRICT;

INSERT INTO world_privacy_log_next (seq, world_id, private, changed_by, as_house, changed_at)
  SELECT seq, world_id, private, changed_by, as_house, changed_at FROM world_privacy_log;

-- Both name the tables about to go; they are made again below.
DROP TRIGGER team_agent_worlds_of_its_organization;
DROP TRIGGER finish_erasure;

-- Children first; dropping a table fires none of its append-only triggers.
DROP TABLE world_privacy_log;
DROP TABLE world_placement_log;
DROP TABLE world_placements;
ALTER TABLE world_placements_next RENAME TO world_placements;
ALTER TABLE world_placement_log_next RENAME TO world_placement_log;
ALTER TABLE world_privacy_log_next RENAME TO world_privacy_log;

CREATE INDEX world_placements_by_account ON world_placements (account_id);
CREATE INDEX world_placement_log_by_world ON world_placement_log (world_id, seq);

CREATE TRIGGER world_placement_log_kept_on_update BEFORE UPDATE ON world_placement_log
WHEN NOT EXISTS (SELECT 1 FROM personal_erasure_requests WHERE alias IS NOT NULL)
BEGIN SELECT RAISE(ABORT,'the placement log is kept'); END;
CREATE TRIGGER world_placement_log_kept_on_delete BEFORE DELETE ON world_placement_log
BEGIN
  SELECT RAISE(ABORT, 'the placement log is kept');
END;
CREATE TRIGGER world_privacy_log_no_update BEFORE UPDATE ON world_privacy_log
WHEN NOT EXISTS (SELECT 1 FROM personal_erasure_requests WHERE alias IS NOT NULL)
BEGIN SELECT RAISE(ABORT,'world_privacy_log is append-only'); END;
CREATE TRIGGER world_privacy_log_no_delete
BEFORE DELETE ON world_privacy_log
BEGIN
  SELECT RAISE(ABORT, 'world_privacy_log is append-only');
END;

-- The owner is an organization or a person, never any other account.
CREATE TRIGGER world_placements_owner_on_insert BEFORE INSERT ON world_placements
WHEN EXISTS (SELECT 1 FROM accounts WHERE id = NEW.account_id)
 AND NOT EXISTS (SELECT 1 FROM team_profiles WHERE account_id = NEW.account_id)
 AND NOT EXISTS (SELECT 1 FROM account_wallets WHERE account_id = NEW.account_id)
BEGIN
  SELECT RAISE(ABORT, 'a world belongs to a person or an organization');
END;
CREATE TRIGGER world_placements_owner_on_update BEFORE UPDATE OF account_id ON world_placements
WHEN EXISTS (SELECT 1 FROM accounts WHERE id = NEW.account_id)
 AND NOT EXISTS (SELECT 1 FROM team_profiles WHERE account_id = NEW.account_id)
 AND NOT EXISTS (SELECT 1 FROM account_wallets WHERE account_id = NEW.account_id)
BEGIN
  SELECT RAISE(ABORT, 'a world belongs to a person or an organization');
END;

CREATE TRIGGER team_agent_worlds_of_its_organization BEFORE INSERT ON team_agent_worlds
WHEN NOT EXISTS (
  SELECT 1 FROM world_placements WHERE world_id = NEW.world_id AND account_id = NEW.account_id
)
BEGIN
  SELECT RAISE(ABORT, 'an AI lives only in the worlds of its own organization');
END;

-- 0035's erasure, with the person's worlds handed over.
CREATE TRIGGER finish_erasure AFTER UPDATE OF alias ON personal_erasure_requests
WHEN NEW.alias IS NOT NULL
BEGIN
  SELECT CASE WHEN NEW.wallet<>OLD.wallet OR NEW.alias=OLD.wallet OR length(NEW.alias)<>42
    OR substr(NEW.alias,1,2)<>'0x' OR trim(substr(NEW.alias,3),'0123456789abcdef')<>''
    THEN RAISE(ABORT,'invalid alias') END;
  -- Never destroy a live release signature, active checkout or unsettled refund.
  SELECT CASE WHEN EXISTS (SELECT 1 FROM fleet_releases f WHERE signer=OLD.wallet AND
    seq=(SELECT max(seq) FROM fleet_releases WHERE engine=f.engine))
    THEN RAISE(ABORT,'replace signed release first') END;
  SELECT CASE WHEN EXISTS (SELECT 1 FROM checkouts WHERE state='open' AND
    (wallet=OLD.wallet OR account_id=(SELECT account_id FROM account_wallets WHERE wallet=OLD.wallet)))
    THEN RAISE(ABORT,'open checkout') END;
  SELECT CASE WHEN EXISTS (SELECT 1 FROM closure_refunds r JOIN ledger_lines l ON r.lot_line_id=l.id
    JOIN account_wallets w ON w.account_id=l.account_id WHERE w.wallet=OLD.wallet AND r.state IN ('due','failed'))
    THEN RAISE(ABORT,'unsettled refund') END;
  SELECT CASE WHEN EXISTS (SELECT 1 FROM account_wallets w JOIN accounts a ON w.account_id=a.id
    WHERE w.wallet=OLD.wallet AND a.kind<>'personal') THEN RAISE(ABORT,'not personal') END;

  DELETE FROM wallet_profiles WHERE wallet=OLD.wallet;
  DELETE FROM wallet_sign_ins WHERE wallet=OLD.wallet;
  DELETE FROM wallet_strip_layouts WHERE wallet=OLD.wallet;
  DELETE FROM ritual_rsvps WHERE wallet=OLD.wallet;
  DELETE FROM community_follows WHERE wallet=OLD.wallet;
  DELETE FROM community_requests WHERE wallet=OLD.wallet;
  UPDATE community_requests SET decided_by=NEW.alias WHERE decided_by=OLD.wallet;
  DELETE FROM community_invitations WHERE created_by=OLD.wallet OR accepted_by=OLD.wallet;
  -- Roles and world assignments cascade; passes have no foreign key.
  DELETE FROM team_agent_passes WHERE (account_id,agent_id) IN
    (SELECT account_id,agent_id FROM team_agents WHERE responsible_wallet=OLD.wallet);
  -- Invalidate guarded writes prepared before the membership change.
  UPDATE team_profiles SET revision=revision+1,
    created_by=CASE WHEN created_by=OLD.wallet THEN NEW.alias ELSE created_by END
    WHERE created_by=OLD.wallet OR account_id IN (
      SELECT account_id FROM team_members WHERE wallet=OLD.wallet OR added_by=OLD.wallet
      UNION SELECT account_id FROM team_agents WHERE responsible_wallet=OLD.wallet OR created_by=OLD.wallet
    );
  DELETE FROM team_agents WHERE responsible_wallet=OLD.wallet;
  UPDATE team_agents SET created_by=NEW.alias WHERE created_by=OLD.wallet;
  DELETE FROM team_members WHERE wallet=OLD.wallet;
  UPDATE team_members SET added_by=NEW.alias WHERE added_by=OLD.wallet;
  UPDATE team_log SET actor=CASE WHEN actor=OLD.wallet THEN NEW.alias ELSE actor END,
    subject=CASE WHEN instr(lower(subject),OLD.wallet)>0 THEN NULL ELSE subject END,detail=NULL
    WHERE actor=OLD.wallet OR instr(lower(subject),OLD.wallet)>0 OR instr(lower(detail),OLD.wallet)>0;
  UPDATE rituals SET created_by=NEW.alias WHERE created_by=OLD.wallet;
  UPDATE community_cards SET edited_by=NEW.alias WHERE edited_by=OLD.wallet;
  UPDATE community_logos SET uploaded_by=NEW.alias WHERE uploaded_by=OLD.wallet;
  UPDATE community_terms SET published_by=NEW.alias WHERE published_by=OLD.wallet;
  UPDATE community_closures SET requested_by=NEW.alias WHERE requested_by=OLD.wallet;
  UPDATE community_closures SET restored_by=NEW.alias WHERE restored_by=OLD.wallet;
  UPDATE world_names SET renamed_by=NEW.alias WHERE renamed_by=OLD.wallet;
  UPDATE world_placements SET placed_by=NEW.alias WHERE placed_by=OLD.wallet;
  UPDATE world_placement_log SET placed_by=NEW.alias WHERE placed_by=OLD.wallet;
  UPDATE world_privacy_log SET changed_by=NEW.alias WHERE changed_by=OLD.wallet;
  UPDATE tariff_versions SET created_by=NEW.alias WHERE created_by=OLD.wallet;
  DELETE FROM fleet_releases WHERE signer=OLD.wallet;
  UPDATE fleet_releases SET published_by=NEW.alias WHERE published_by=OLD.wallet;

  -- Move references before deleting the deterministic account. Preserve the
  -- amount, tax, line order, lots, corrections and world/day keys.
  INSERT INTO accounts(id,kind,created_at) SELECT NEW.book_id,kind,created_at FROM accounts
    WHERE id=(SELECT account_id FROM account_wallets WHERE wallet=OLD.wallet);
  -- The world of an erased person goes to Numen Games, private, in this very
  -- statement (0043). Its logs keep the closed book's id, never the person's.
  INSERT INTO accounts(id,kind,created_at)
    SELECT 'acc_t_2e2dd18c880ba974da1512dc7cde2431','team',strftime('%Y-%m-%dT%H:%M:%fZ','now')
    WHERE EXISTS (SELECT 1 FROM world_placements p JOIN account_wallets w USING(account_id) WHERE w.wallet=OLD.wallet)
      AND NOT EXISTS (SELECT 1 FROM accounts WHERE id='acc_t_2e2dd18c880ba974da1512dc7cde2431');
  INSERT INTO team_profiles(account_id,name,created_by,created_at)
    SELECT 'acc_t_2e2dd18c880ba974da1512dc7cde2431','Numen Games',NEW.alias,strftime('%Y-%m-%dT%H:%M:%fZ','now')
    WHERE EXISTS (SELECT 1 FROM world_placements p JOIN account_wallets w USING(account_id) WHERE w.wallet=OLD.wallet)
      AND NOT EXISTS (SELECT 1 FROM team_profiles WHERE account_id='acc_t_2e2dd18c880ba974da1512dc7cde2431');
  INSERT INTO world_placement_log(world_id,account_id,from_account_id,placed_by,placed_at)
    SELECT world_id,'acc_t_2e2dd18c880ba974da1512dc7cde2431',NEW.book_id,NEW.alias,strftime('%Y-%m-%dT%H:%M:%fZ','now')
      FROM world_placements WHERE account_id=(SELECT account_id FROM account_wallets WHERE wallet=OLD.wallet) ORDER BY world_id;
  INSERT INTO world_privacy_log(world_id,private,changed_by,as_house,changed_at)
    SELECT world_id,1,NEW.alias,1,strftime('%Y-%m-%dT%H:%M:%fZ','now') FROM world_placements
     WHERE account_id=(SELECT account_id FROM account_wallets WHERE wallet=OLD.wallet) AND private=0 ORDER BY world_id;
  UPDATE world_placements SET account_id='acc_t_2e2dd18c880ba974da1512dc7cde2431',private=1,
    placed_by=NEW.alias,placed_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
    WHERE account_id=(SELECT account_id FROM account_wallets WHERE wallet=OLD.wallet);
  UPDATE world_placement_log SET account_id=NEW.book_id
    WHERE account_id=(SELECT account_id FROM account_wallets WHERE wallet=OLD.wallet);
  UPDATE world_placement_log SET from_account_id=NEW.book_id
    WHERE from_account_id=(SELECT account_id FROM account_wallets WHERE wallet=OLD.wallet);
  DELETE FROM at_zero_periods WHERE account_id=(SELECT account_id FROM account_wallets WHERE wallet=OLD.wallet);
  DELETE FROM keep_marks WHERE account_id=(SELECT account_id FROM account_wallets WHERE wallet=OLD.wallet);
  DELETE FROM close_reports WHERE account_id=(SELECT account_id FROM account_wallets WHERE wallet=OLD.wallet);
  UPDATE worlds SET account_id=NEW.book_id WHERE account_id=(SELECT account_id FROM account_wallets WHERE wallet=OLD.wallet);
  UPDATE checkouts SET id='cs_closed_'||lower(hex(randomblob(20))),
    wallet=CASE WHEN wallet=OLD.wallet THEN '0x'||lower(hex(randomblob(20))) ELSE wallet END,
    account_id=CASE WHEN account_id=(SELECT account_id FROM account_wallets WHERE wallet=OLD.wallet)
      THEN NEW.book_id ELSE account_id END
    WHERE wallet=OLD.wallet OR account_id=(SELECT account_id FROM account_wallets WHERE wallet=OLD.wallet);
  UPDATE closure_refunds SET stripe_payment_id='closed_'||lower(hex(randomblob(20)))
    WHERE stripe_payment_id IS NOT NULL AND lot_line_id IN
      (SELECT id FROM ledger_lines WHERE account_id=(SELECT account_id FROM account_wallets WHERE wallet=OLD.wallet));
  UPDATE ledger_lines SET account_id=NEW.book_id,
    stripe_payment_id=CASE WHEN stripe_payment_id IS NOT NULL THEN 'closed_'||lower(hex(randomblob(20))) END,
    stripe_invoice_id=CASE WHEN stripe_invoice_id IS NOT NULL THEN 'closed_'||lower(hex(randomblob(20))) END,
    stripe_event_id=CASE WHEN stripe_event_id IS NOT NULL THEN 'closed_'||lower(hex(randomblob(20))) END,
    "by"=CASE WHEN "by" IS NOT NULL THEN 'redacted' END,
    reason=CASE WHEN reason IS NOT NULL THEN 'redacted' END
    WHERE account_id=(SELECT account_id FROM account_wallets WHERE wallet=OLD.wallet);
  UPDATE ledger_lines SET "by"='redacted',reason='redacted'
    WHERE kind='adjustment' AND (instr(lower("by"),OLD.wallet)>0 OR instr(lower(reason),OLD.wallet)>0);
  -- Never accept a residual literal in a ledger key or another retained field.
  -- References to a line are covered by checking its primary key.
  SELECT CASE WHEN EXISTS (
    SELECT 1 FROM ledger_lines l LEFT JOIN account_wallets w ON w.wallet=OLD.wallet
    WHERE instr(lower(json_array(l.id,l.account_id,l.world_id,l.machine,l.size,l."by",l.reason,
      l.stripe_payment_id,l.stripe_invoice_id,l.stripe_event_id)),OLD.wallet)>0
      OR instr(lower(json_array(l.id,l.account_id,l.world_id,l.machine,l.size,l."by",l.reason,
      l.stripe_payment_id,l.stripe_invoice_id,l.stripe_event_id)),lower(w.account_id))>0
  ) THEN RAISE(ABORT,'protected identifier') END;
  -- Defer the one parent deletion to the end of this statement: SQLite
  -- checks immediate foreign keys after all trigger actions have run.
  DELETE FROM accounts WHERE id=(SELECT account_id FROM account_wallets WHERE wallet=OLD.wallet);
  DELETE FROM account_wallets WHERE wallet=OLD.wallet;
  DELETE FROM personal_erasure_requests WHERE wallet=OLD.wallet;
  SELECT CASE WHEN EXISTS (SELECT 1 FROM personal_erasure_requests WHERE alias IS NOT NULL)
    THEN RAISE(ABORT,'incomplete erasure') END;
END;
