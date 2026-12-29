-- Worlds and the fleet take a person number (2026-12-28): five tables rebuilt as
-- in 0045, so that who named, placed, hid or published accepts `per_` and 32 hex
-- digits besides a `0x…` address. `fleet_releases.signature` and `signer` stay
-- as they are: a release is signed by a wallet. No column, row, index or trigger
-- changes.

PRAGMA defer_foreign_keys = on;
CREATE TABLE keep_world_names AS SELECT * FROM world_names;
CREATE TABLE keep_world_placement_log AS SELECT * FROM world_placement_log;
CREATE TABLE keep_world_privacy_log AS SELECT * FROM world_privacy_log;
CREATE TABLE keep_world_placements AS SELECT * FROM world_placements;
CREATE TABLE keep_fleet_releases AS SELECT * FROM fleet_releases;
DROP TABLE world_names;
DROP TABLE world_placement_log;
DROP TABLE world_privacy_log;
DROP TABLE world_placements;
DROP TABLE fleet_releases;
CREATE TABLE fleet_releases (
  engine TEXT NOT NULL CHECK (engine = 'numinia-engine'),
  seq INTEGER NOT NULL CHECK (seq >= 1),
  image TEXT NOT NULL CHECK (
    image = '' OR (
      length(image) = length('ghcr.io/numengames/numinia-engine@sha256:') + 64
      AND substr(image, 1, length('ghcr.io/numengames/numinia-engine@sha256:'))
        = 'ghcr.io/numengames/numinia-engine@sha256:'
      AND length(trim(substr(image, length('ghcr.io/numengames/numinia-engine@sha256:') + 1), '0123456789abcdef')) = 0
    )
  ),
  commit_sha TEXT NOT NULL CHECK (
    (image = '' AND commit_sha = '') OR (
      image <> '' AND length(commit_sha) BETWEEN 7 AND 40
      AND length(trim(commit_sha, '0123456789abcdef')) = 0
    )
  ),
  issued_at INTEGER NOT NULL CHECK (issued_at >= 0),
  signature TEXT NOT NULL CHECK (
    length(signature) = 132 AND substr(signature, 1, 2) = '0x'
    AND length(trim(substr(signature, 3), '0123456789abcdef')) = 0
  ),
  signer TEXT NOT NULL CHECK (
    length(signer) = 42 AND substr(signer, 1, 2) = '0x'
    AND length(trim(substr(signer, 3), '0123456789abcdef')) = 0
  ),
  published_by TEXT NOT NULL CHECK (
    (length(published_by) = 42 AND substr(published_by, 1, 2) = '0x'
    AND length(trim(substr(published_by, 3), '0123456789abcdef')) = 0)
    OR (length(published_by) = 36 AND substr(published_by, 1, 4) = 'per_' AND length(trim(substr(published_by, 5), '0123456789abcdef')) = 0)
  ),
  published_at TEXT NOT NULL CHECK (strftime('%Y-%m-%dT%H:%M:%fZ', published_at) IS published_at),
  PRIMARY KEY (engine, seq)
) STRICT;
INSERT INTO fleet_releases ("engine", "seq", "image", "commit_sha", "issued_at", "signature", "signer", "published_by", "published_at") SELECT "engine", "seq", "image", "commit_sha", "issued_at", "signature", "signer", "published_by", "published_at" FROM keep_fleet_releases;
DROP TABLE keep_fleet_releases;
CREATE TABLE "world_placements" (
  world_id TEXT NOT NULL PRIMARY KEY CHECK (
    length(world_id) BETWEEN 1 AND 63
    AND length(trim(world_id, 'abcdefghijklmnopqrstuvwxyz0123456789-')) = 0
    AND substr(world_id, 1, 1) <> '-' AND substr(world_id, -1, 1) <> '-'
    AND instr(world_id, '--') = 0
  ),
  account_id TEXT NOT NULL REFERENCES accounts (id),
  placed_by TEXT NOT NULL CHECK (
    (length(placed_by) = 42 AND substr(placed_by, 1, 2) = '0x'
    AND length(trim(substr(placed_by, 3), '0123456789abcdef')) = 0)
    OR (length(placed_by) = 36 AND substr(placed_by, 1, 4) = 'per_' AND length(trim(substr(placed_by, 5), '0123456789abcdef')) = 0)
  ),
  placed_at TEXT NOT NULL CHECK (strftime('%Y-%m-%dT%H:%M:%fZ', placed_at) IS placed_at),
  private INTEGER NOT NULL DEFAULT 0 CHECK (private IN (0, 1))
) STRICT;
INSERT INTO world_placements ("world_id", "account_id", "placed_by", "placed_at", "private") SELECT "world_id", "account_id", "placed_by", "placed_at", "private" FROM keep_world_placements;
DROP TABLE keep_world_placements;
CREATE TABLE "world_privacy_log" (
  seq INTEGER NOT NULL PRIMARY KEY,
  world_id TEXT NOT NULL REFERENCES "world_placements" (world_id),
  private INTEGER NOT NULL CHECK (private IN (0, 1)),
  changed_by TEXT NOT NULL CHECK (
    (length(changed_by) = 42 AND substr(changed_by, 1, 2) = '0x'
    AND length(trim(substr(changed_by, 3), '0123456789abcdef')) = 0)
    OR (length(changed_by) = 36 AND substr(changed_by, 1, 4) = 'per_' AND length(trim(substr(changed_by, 5), '0123456789abcdef')) = 0)
  ),
  as_house INTEGER NOT NULL CHECK (as_house IN (0, 1)),
  changed_at TEXT NOT NULL CHECK (strftime('%Y-%m-%dT%H:%M:%fZ', changed_at) IS changed_at)
) STRICT;
INSERT INTO world_privacy_log ("seq", "world_id", "private", "changed_by", "as_house", "changed_at") SELECT "seq", "world_id", "private", "changed_by", "as_house", "changed_at" FROM keep_world_privacy_log;
DROP TABLE keep_world_privacy_log;
CREATE TABLE "world_placement_log" (
  seq INTEGER NOT NULL PRIMARY KEY,
  world_id TEXT NOT NULL,
  account_id TEXT NOT NULL REFERENCES accounts (id),
  -- The owner the world left, when it was placed before.
  from_account_id TEXT REFERENCES accounts (id),
  placed_by TEXT NOT NULL CHECK (
    (length(placed_by) = 42 AND substr(placed_by, 1, 2) = '0x'
    AND length(trim(substr(placed_by, 3), '0123456789abcdef')) = 0)
    OR (length(placed_by) = 36 AND substr(placed_by, 1, 4) = 'per_' AND length(trim(substr(placed_by, 5), '0123456789abcdef')) = 0)
  ),
  placed_at TEXT NOT NULL CHECK (strftime('%Y-%m-%dT%H:%M:%fZ', placed_at) IS placed_at)
) STRICT;
INSERT INTO world_placement_log ("seq", "world_id", "account_id", "from_account_id", "placed_by", "placed_at") SELECT "seq", "world_id", "account_id", "from_account_id", "placed_by", "placed_at" FROM keep_world_placement_log;
DROP TABLE keep_world_placement_log;
CREATE TABLE world_names (
  world_id TEXT NOT NULL PRIMARY KEY CHECK (
    length(world_id) BETWEEN 1 AND 63
    AND length(trim(world_id, 'abcdefghijklmnopqrstuvwxyz0123456789-')) = 0
    AND substr(world_id, 1, 1) <> '-' AND substr(world_id, -1, 1) <> '-'
    AND instr(world_id, '--') = 0
  ),
  name TEXT NOT NULL CHECK (
    length(name) BETWEEN 1 AND 80 AND trim(name) = name
  ),
  renamed_by TEXT NOT NULL CHECK (
    (length(renamed_by) = 42 AND substr(renamed_by, 1, 2) = '0x'
    AND length(trim(substr(renamed_by, 3), '0123456789abcdef')) = 0)
    OR (length(renamed_by) = 36 AND substr(renamed_by, 1, 4) = 'per_' AND length(trim(substr(renamed_by, 5), '0123456789abcdef')) = 0)
  ),
  renamed_at TEXT NOT NULL CHECK (strftime('%Y-%m-%dT%H:%M:%fZ', renamed_at) IS renamed_at)
) STRICT;
INSERT INTO world_names ("world_id", "name", "renamed_by", "renamed_at") SELECT "world_id", "name", "renamed_by", "renamed_at" FROM keep_world_names;
DROP TABLE keep_world_names;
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
