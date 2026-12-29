-- The marker exists only inside one UPDATE statement. It cannot be set on
-- insert. The AFTER trigger consumes the request or rolls the statement back.
ALTER TABLE personal_erasure_requests ADD COLUMN alias TEXT;
ALTER TABLE personal_erasure_requests ADD COLUMN book_id TEXT;
CREATE TRIGGER erasure_insert_pending BEFORE INSERT ON personal_erasure_requests
WHEN NEW.alias IS NOT NULL BEGIN SELECT RAISE(ABORT,'pending only'); END;

-- Preserve the existing mutation guards outside the synchronous redaction.
-- Even inside it, no accounting amount, id, order or allocation can change.
DROP TRIGGER ledger_lines_no_update;
CREATE TRIGGER ledger_lines_no_update BEFORE UPDATE ON ledger_lines
WHEN NOT EXISTS (SELECT 1 FROM personal_erasure_requests WHERE alias IS NOT NULL)
 OR NEW.id IS NOT OLD.id OR NEW.kind IS NOT OLD.kind OR NEW.at IS NOT OLD.at
 OR NEW.amount_cents IS NOT OLD.amount_cents OR NEW.vat_cents IS NOT OLD.vat_cents
 OR NEW.world_id IS NOT OLD.world_id OR NEW.machine IS NOT OLD.machine OR NEW.day IS NOT OLD.day
 OR NEW.minutes_running IS NOT OLD.minutes_running OR NEW.minutes_stopped IS NOT OLD.minutes_stopped
 OR NEW.size IS NOT OLD.size OR NEW.tariff_version_id IS NOT OLD.tariff_version_id
 OR NEW.corrects_line_id IS NOT OLD.corrects_line_id OR NEW.lot_line_id IS NOT OLD.lot_line_id
BEGIN SELECT RAISE(ABORT,'append-only'); END;
DROP TRIGGER checkouts_only_state_changes;
CREATE TRIGGER checkouts_only_state_changes BEFORE UPDATE ON checkouts
WHEN NEW.amount_key IS NOT OLD.amount_key OR NEW.created_at IS NOT OLD.created_at
 OR (OLD.state='paid' AND NEW.state<>'paid')
 OR ((NEW.id IS NOT OLD.id OR NEW.account_id IS NOT OLD.account_id OR NEW.wallet IS NOT OLD.wallet)
     AND NOT EXISTS (SELECT 1 FROM personal_erasure_requests WHERE alias IS NOT NULL))
BEGIN SELECT RAISE(ABORT,'a checkout changes only its state, and a paid one stays paid'); END;
DROP TRIGGER closure_refunds_only_state_changes;
CREATE TRIGGER closure_refunds_only_state_changes BEFORE UPDATE ON closure_refunds
WHEN NEW.closure_id IS NOT OLD.closure_id OR NEW.lot_line_id IS NOT OLD.lot_line_id
 OR NEW.amount_cents IS NOT OLD.amount_cents OR NEW.created_at IS NOT OLD.created_at
 OR (NEW.stripe_payment_id IS NOT OLD.stripe_payment_id AND NOT EXISTS
     (SELECT 1 FROM personal_erasure_requests WHERE alias IS NOT NULL))
BEGIN SELECT RAISE(ABORT,'a refund order changes only its state'); END;
DROP TRIGGER tariff_versions_no_update;
CREATE TRIGGER tariff_versions_no_update BEFORE UPDATE ON tariff_versions
WHEN NOT EXISTS (SELECT 1 FROM personal_erasure_requests WHERE alias IS NOT NULL)
BEGIN SELECT RAISE(ABORT,'append-only'); END;
DROP TRIGGER world_placement_log_kept_on_update;
CREATE TRIGGER world_placement_log_kept_on_update BEFORE UPDATE ON world_placement_log
WHEN NOT EXISTS (SELECT 1 FROM personal_erasure_requests WHERE alias IS NOT NULL)
BEGIN SELECT RAISE(ABORT,'the placement log is kept'); END;
DROP TRIGGER world_privacy_log_no_update;
CREATE TRIGGER world_privacy_log_no_update BEFORE UPDATE ON world_privacy_log
WHEN NOT EXISTS (SELECT 1 FROM personal_erasure_requests WHERE alias IS NOT NULL)
BEGIN SELECT RAISE(ABORT,'world_privacy_log is append-only'); END;
DROP TRIGGER team_log_kept_on_update;
CREATE TRIGGER team_log_kept_on_update BEFORE UPDATE ON team_log
WHEN NOT EXISTS (SELECT 1 FROM personal_erasure_requests WHERE alias IS NOT NULL)
BEGIN SELECT RAISE(ABORT,'the organization''s log is kept'); END;
DROP TRIGGER community_requests_decided_once;
CREATE TRIGGER community_requests_decided_once BEFORE UPDATE ON community_requests
WHEN OLD.state<>'open' AND NOT EXISTS (SELECT 1 FROM personal_erasure_requests WHERE alias IS NOT NULL)
BEGIN SELECT RAISE(ABORT,'a decided request is kept'); END;
DROP TRIGGER community_terms_kept_on_update;
CREATE TRIGGER community_terms_kept_on_update BEFORE UPDATE ON community_terms
WHEN NOT EXISTS (SELECT 1 FROM personal_erasure_requests WHERE alias IS NOT NULL)
BEGIN SELECT RAISE(ABORT,'a published version of the terms is kept'); END;
DROP TRIGGER rituals_cancelled_once;
CREATE TRIGGER rituals_cancelled_once BEFORE UPDATE ON rituals
WHEN (OLD.cancelled_at IS NOT NULL OR NEW.id<>OLD.id OR NEW.community_id<>OLD.community_id
 OR NEW.title<>OLD.title OR NEW.starts<>OLD.starts OR NEW.ends<>OLD.ends OR NEW.all_day<>OLD.all_day
 OR NEW.mode<>OLD.mode OR NEW.where_text<>OLD.where_text OR NEW.note IS NOT OLD.note
 OR NEW.world_id IS NOT OLD.world_id OR NEW.created_by<>OLD.created_by OR NEW.created_at<>OLD.created_at)
 AND NOT EXISTS (SELECT 1 FROM personal_erasure_requests WHERE alias IS NOT NULL)
BEGIN SELECT RAISE(ABORT,'a published encounter only gets cancelled'); END;
DROP TRIGGER community_closures_only_forward;
CREATE TRIGGER community_closures_only_forward BEFORE UPDATE ON community_closures
WHEN (NEW.id IS NOT OLD.id OR NEW.community_id IS NOT OLD.community_id
 OR NEW.account_id IS NOT OLD.account_id OR NEW.requested_by IS NOT OLD.requested_by
 OR NEW.requested_at IS NOT OLD.requested_at OR NEW.restore_until IS NOT OLD.restore_until
 OR OLD.restored_at IS NOT NULL OR OLD.purged_at IS NOT NULL
 OR (NEW.restored_at IS NOT NULL AND NEW.restored_at>=OLD.restore_until))
 AND NOT EXISTS (SELECT 1 FROM personal_erasure_requests WHERE alias IS NOT NULL)
BEGIN SELECT RAISE(ABORT,'a closure only moves forward: restored in time, or purged once'); END;

CREATE TABLE wallet_session_epochs (
  wallet TEXT PRIMARY KEY NOT NULL,
  epoch TEXT NOT NULL CHECK(length(epoch)=40)
) STRICT;
CREATE TRIGGER revoke_sessions AFTER DELETE ON personal_erasure_requests
WHEN OLD.alias IS NOT NULL
BEGIN DELETE FROM wallet_session_epochs WHERE wallet=OLD.wallet; END;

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
