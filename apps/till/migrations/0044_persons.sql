-- A person and their keys (2026-12-28). Who already has data keeps their wallet
-- address as person number, with that wallet as a key; a new person will be
-- `per_` and 32 hex digits. Only new tables: no existing row changes.

CREATE TABLE persons (
  number TEXT NOT NULL PRIMARY KEY CHECK (
    (length(number) = 42 AND substr(number, 1, 2) = '0x'
      AND length(trim(substr(number, 3), '0123456789abcdef')) = 0)
    OR (length(number) = 36 AND substr(number, 1, 4) = 'per_'
      AND length(trim(substr(number, 5), '0123456789abcdef')) = 0)
  ),
  created_at TEXT NOT NULL CHECK (strftime('%Y-%m-%dT%H:%M:%fZ', created_at) IS created_at)
) STRICT;

CREATE TABLE person_keys (
  id TEXT NOT NULL PRIMARY KEY CHECK (length(id) = 32 AND length(trim(id, '0123456789abcdef')) = 0),
  person TEXT NOT NULL REFERENCES persons (number),
  method TEXT NOT NULL CHECK (length(method) BETWEEN 2 AND 32),
  alg TEXT NOT NULL CHECK (length(alg) BETWEEN 1 AND 40),
  key_id TEXT NOT NULL CHECK (length(key_id) BETWEEN 1 AND 512),
  data TEXT CHECK (data IS NULL OR (json_valid(data) AND length(data) <= 16384)),
  created_at TEXT NOT NULL CHECK (strftime('%Y-%m-%dT%H:%M:%fZ', created_at) IS created_at),
  revoked_at TEXT CHECK (revoked_at IS NULL OR strftime('%Y-%m-%dT%H:%M:%fZ', revoked_at) IS revoked_at)
) STRICT;

-- A live key belongs to one person.
CREATE UNIQUE INDEX person_keys_one_live ON person_keys (method, key_id) WHERE revoked_at IS NULL;
CREATE INDEX person_keys_by_person ON person_keys (person);

-- The erasure consumes its request; the person and their keys go with it. A
-- replay over a restored copy keeps what was made after its cutoff.
CREATE TRIGGER erase_person AFTER DELETE ON personal_erasure_requests
WHEN OLD.alias IS NOT NULL
BEGIN
  DELETE FROM person_keys WHERE person = OLD.wallet
    AND (OLD.replay_through IS NULL OR created_at <= OLD.replay_through);
  DELETE FROM persons WHERE number = OLD.wallet
    AND (OLD.replay_through IS NULL OR created_at <= OLD.replay_through)
    AND NOT EXISTS (SELECT 1 FROM person_keys WHERE person = OLD.wallet);
END;

-- Seeded: whoever has an account, a sign-in, a membership, a profile, settings,
-- follows, an attendance, a request, an AI in their charge or a session. An
-- address that only signs a record as its author is not. D1 rejects a long
-- compound SELECT: one insert per source.
CREATE TABLE keep_seen (wallet TEXT NOT NULL, at TEXT) STRICT;
INSERT INTO keep_seen SELECT w.wallet, a.created_at FROM account_wallets w JOIN accounts a ON a.id = w.account_id;
INSERT INTO keep_seen SELECT wallet, first_seen_at FROM wallet_sign_ins;
INSERT INTO keep_seen SELECT wallet, added_at FROM team_members;
INSERT INTO keep_seen SELECT wallet, updated_at FROM wallet_profiles;
INSERT INTO keep_seen SELECT wallet, updated_at FROM wallet_strip_layouts;
INSERT INTO keep_seen SELECT wallet, created_at FROM community_follows;
INSERT INTO keep_seen SELECT wallet, created_at FROM ritual_rsvps;
INSERT INTO keep_seen SELECT wallet, created_at FROM community_requests;
INSERT INTO keep_seen SELECT responsible_wallet, created_at FROM team_agents;
INSERT INTO keep_seen SELECT wallet, strftime('%Y-%m-%dT%H:%M:%fZ', issued_at, 'unixepoch') FROM device_sessions;
INSERT INTO keep_seen SELECT wallet, issued_at FROM wallet_session_epochs;

-- The session tables never required the shape of an address: what is not one is
-- nobody, and must not stop the migration. A session without a date counts as
-- the oldest, as the replay of an erasure already reads it.
INSERT INTO persons (number, created_at)
  SELECT wallet, coalesce(min(at), '1970-01-01T00:00:00.000Z') FROM keep_seen
   WHERE length(wallet) = 42 AND substr(wallet, 1, 2) = '0x'
     AND length(trim(substr(wallet, 3), '0123456789abcdef')) = 0
   GROUP BY wallet;
DROP TABLE keep_seen;

INSERT INTO person_keys (id, person, method, alg, key_id, created_at)
  SELECT lower(hex(randomblob(16))), number, 'wallet', 'secp256k1', number, created_at FROM persons;
