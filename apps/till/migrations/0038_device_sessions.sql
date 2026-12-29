-- Only offline reconciliation can advance this singleton. A new installation starts open.
CREATE TABLE access_recovery (
  id INTEGER PRIMARY KEY CHECK(id=1),
  epoch INTEGER NOT NULL CHECK(epoch BETWEEN 0 AND 2147483647),
  opens_at INTEGER NOT NULL,
  source_digest TEXT,
  CHECK((epoch=0 AND opens_at=0 AND source_digest IS NULL) OR
        (epoch>0 AND opens_at>0 AND source_digest IS NOT NULL AND length(source_digest)=64))
) STRICT;
INSERT INTO access_recovery VALUES (1,0,0,NULL);

-- Only the digest of a verified challenge, shared by every wallet and Worker.
CREATE TABLE login_nonces (
  digest TEXT PRIMARY KEY NOT NULL CHECK(length(digest)=64),
  expires_at INTEGER NOT NULL
) STRICT;
CREATE INDEX login_nonces_expiry ON login_nonces(expires_at);

-- The public id is independent of the credential; the credential itself never lands in D1.
CREATE TABLE device_sessions (
  id TEXT PRIMARY KEY NOT NULL CHECK(length(id)=32),
  sid_hash TEXT NOT NULL UNIQUE CHECK(length(sid_hash)=64),
  wallet TEXT NOT NULL,
  device TEXT NOT NULL CHECK(length(device) BETWEEN 1 AND 64),
  issued_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL CHECK(expires_at > issued_at AND expires_at <= issued_at + 43200),
  restore_epoch INTEGER NOT NULL CHECK(restore_epoch >= 0)
) STRICT;
CREATE INDEX device_sessions_wallet ON device_sessions(wallet,restore_epoch,expires_at);
CREATE INDEX device_sessions_expiry ON device_sessions(expires_at);

CREATE TRIGGER erase_device_sessions AFTER DELETE ON personal_erasure_requests
WHEN OLD.alias IS NOT NULL
BEGIN
  DELETE FROM device_sessions WHERE wallet=OLD.wallet;
END;

-- Keep the latest decision, independent of community membership or personal erasure.
CREATE TABLE account_blocks (
  wallet_hash TEXT PRIMARY KEY NOT NULL CHECK(length(wallet_hash)=64),
  blocked INTEGER NOT NULL CHECK(blocked IN (0,1)),
  actor_hash TEXT NOT NULL CHECK(length(actor_hash)=64 AND actor_hash<>wallet_hash),
  reason TEXT NOT NULL CHECK(length(reason) BETWEEN 1 AND 300),
  changed_at INTEGER NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0)
) STRICT;
