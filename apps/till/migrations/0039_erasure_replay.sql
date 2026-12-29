-- Only a replay sets the cutoff, in the statement that consumes the request.
-- An ordinary erasure still clears all sessions and the entire current profile.
ALTER TABLE personal_erasure_requests ADD COLUMN replay_through TEXT
  CHECK(replay_through IS NULL OR (alias IS NOT NULL AND
    strftime('%Y-%m-%dT%H:%M:%fZ',replay_through) IS replay_through));
ALTER TABLE wallet_session_epochs ADD COLUMN issued_at TEXT
  CHECK(issued_at IS NULL OR strftime('%Y-%m-%dT%H:%M:%fZ',issued_at) IS issued_at);

DROP TRIGGER revoke_sessions;
CREATE TRIGGER revoke_sessions AFTER DELETE ON personal_erasure_requests
WHEN OLD.alias IS NOT NULL
BEGIN
  DELETE FROM wallet_session_epochs WHERE wallet=OLD.wallet AND
    (OLD.replay_through IS NULL OR issued_at IS NULL OR issued_at<=OLD.replay_through);
END;
DROP TRIGGER erase_device_sessions;
CREATE TRIGGER erase_device_sessions AFTER DELETE ON personal_erasure_requests
WHEN OLD.alias IS NOT NULL
BEGIN
  DELETE FROM device_sessions WHERE wallet=OLD.wallet AND
    (OLD.replay_through IS NULL OR issued_at<=unixepoch(OLD.replay_through));
END;

-- Keep 0035's guarded book redaction intact. These two singleton rows can
-- already belong to a later registration. Preserve them in the same statement.
CREATE TRIGGER replay_keep_profile AFTER DELETE ON wallet_profiles
WHEN EXISTS (SELECT 1 FROM personal_erasure_requests
             WHERE wallet=OLD.wallet AND replay_through<OLD.updated_at)
BEGIN
  INSERT INTO wallet_profiles(wallet,name,avatar,updated_at)
    VALUES(OLD.wallet,OLD.name,OLD.avatar,OLD.updated_at);
END;
CREATE TRIGGER replay_keep_sign_in AFTER DELETE ON wallet_sign_ins
WHEN EXISTS (SELECT 1 FROM personal_erasure_requests
             WHERE wallet=OLD.wallet AND replay_through<OLD.last_seen_at)
BEGIN
  INSERT INTO wallet_sign_ins(wallet,first_seen_at,last_seen_at)
    SELECT OLD.wallet,CASE WHEN OLD.first_seen_at<=replay_through THEN OLD.last_seen_at ELSE OLD.first_seen_at END,
           OLD.last_seen_at FROM personal_erasure_requests WHERE wallet=OLD.wallet;
END;

-- Do not apply a wallet-wide redaction across ambiguous, later relationships.
CREATE TRIGGER replay_mixed_relationships BEFORE UPDATE OF alias ON personal_erasure_requests
WHEN NEW.replay_through IS NOT NULL AND (
  EXISTS (SELECT 1 FROM team_members WHERE wallet=OLD.wallet AND added_at>NEW.replay_through) OR
  EXISTS (SELECT 1 FROM team_agents WHERE responsible_wallet=OLD.wallet AND created_at>NEW.replay_through) OR
  EXISTS (SELECT 1 FROM community_invitations WHERE (created_by=OLD.wallet OR accepted_by=OLD.wallet)
    AND (created_at>NEW.replay_through OR accepted_at>NEW.replay_through)) OR
  EXISTS (SELECT 1 FROM community_requests WHERE wallet=OLD.wallet AND created_at>NEW.replay_through) OR
  EXISTS (SELECT 1 FROM community_follows WHERE wallet=OLD.wallet AND created_at>NEW.replay_through) OR
  EXISTS (SELECT 1 FROM ritual_rsvps WHERE wallet=OLD.wallet AND created_at>NEW.replay_through) OR
  EXISTS (SELECT 1 FROM wallet_strip_layouts WHERE wallet=OLD.wallet AND updated_at>NEW.replay_through))
BEGIN SELECT RAISE(ABORT,'mixed erasure history'); END;

-- Consume a request and enqueue its publication in the very same statement.
-- The transient delivery fields are never set by a restore. No clear wallet
-- is retained in the queue, and confirmation removes just this cutoff.
CREATE TABLE erasure_outbox (
  wallet_hash TEXT NOT NULL PRIMARY KEY CHECK(length(wallet_hash)=64 AND
    trim(wallet_hash,'0123456789abcdef')=''),
  at TEXT NOT NULL CHECK(strftime('%Y-%m-%dT%H:%M:%fZ',at) IS at)
) STRICT;
ALTER TABLE personal_erasure_requests ADD COLUMN delivery_hash TEXT;
ALTER TABLE personal_erasure_requests ADD COLUMN delivery_at TEXT;
CREATE TRIGGER enqueue_erasure AFTER DELETE ON personal_erasure_requests
WHEN OLD.alias IS NOT NULL AND OLD.replay_through IS NULL
BEGIN
  SELECT CASE WHEN OLD.delivery_at<OLD.requested_at THEN RAISE(ABORT,'invalid erasure cutoff') END;
  SELECT CASE WHEN EXISTS (SELECT 1 FROM wallet_profiles WHERE wallet=OLD.wallet)
    OR EXISTS (SELECT 1 FROM wallet_sign_ins WHERE wallet=OLD.wallet)
    OR EXISTS (SELECT 1 FROM account_wallets WHERE wallet=OLD.wallet)
    THEN RAISE(ABORT,'incomplete personal erasure') END;
  INSERT INTO erasure_outbox(wallet_hash,at) VALUES (OLD.delivery_hash,OLD.delivery_at);
END;
