-- Creating a community (2026-12-09, local): the till learns two things.
--
--  1. Invitations. Only an Oracle creates a community; the person in charge
--     is either an Oracle named at once (a stand-in) or someone from outside,
--     reached by a link. `community_invitations` is that link: a single-use
--     token that expires, can be revoked, and — when accepted — makes the
--     person the community's owner. The token itself is never stored, only
--     its SHA-256 in hex (`token_hash`); the screen shows it once. `email` is
--     a note of whom the link is for and is never verified. The name of the
--     community is kept on the row because the organization may not be open
--     yet when the link is opened, and the house names it when it opens.
--     `account_id` is filled when the organization is open (at the invitation
--     or at its acceptance). The row is personal data (an email, a wallet):
--     the purge of a closed community erases it.
--
--  2. Stand-in owners. `team_members.stand_in` marks an owner the house
--     appointed while the community waits for the person who will run it.
--     A stand-in is an owner (`owner = 1`) — never the other way round. The
--     person who accepts an invitation, or whose claim is accepted, becomes the
--     owner and the stand-ins are made administrators (owner 0, stand_in 0).
--
-- The organization's log learns two acts (`invitation-accepted`,
-- `stand-in-appointed`): a CHECK cannot be altered in SQLite, so `team_log` is
-- rebuilt with the longer list, as 0021 did, and its lines are copied as they
-- are; it stays append-only.
--
-- 0001 to 0031 are applied to the live database and never edited. The Worker
-- still running during the deploy never reads this table or this column.

CREATE TABLE community_invitations (
  id TEXT NOT NULL PRIMARY KEY CHECK (
    length(id) = 36 AND substr(id, 1, 4) = 'inv_'
    AND length(trim(substr(id, 5), '0123456789abcdef')) = 0
  ),
  community_id TEXT NOT NULL CHECK (
    length(community_id) BETWEEN 1 AND 63
    AND length(trim(community_id, 'abcdefghijklmnopqrstuvwxyz0123456789-')) = 0
    AND substr(community_id, 1, 1) <> '-'
  ),
  community_name TEXT NOT NULL CHECK (community_name = trim(community_name) AND length(community_name) BETWEEN 1 AND 240),
  account_id TEXT REFERENCES accounts (id),
  token_hash TEXT NOT NULL UNIQUE CHECK (
    length(token_hash) = 64 AND length(trim(token_hash, '0123456789abcdef')) = 0
  ),
  email TEXT CHECK (email IS NULL OR (email = trim(email) AND length(email) BETWEEN 3 AND 254)),
  created_by TEXT NOT NULL CHECK (
    length(created_by) = 42 AND substr(created_by, 1, 2) = '0x'
    AND length(trim(substr(created_by, 3), '0123456789abcdef')) = 0
  ),
  created_at TEXT NOT NULL CHECK (strftime('%Y-%m-%dT%H:%M:%fZ', created_at) IS created_at),
  expires_at TEXT NOT NULL CHECK (
    strftime('%Y-%m-%dT%H:%M:%fZ', expires_at) IS expires_at AND expires_at > created_at
  ),
  accepted_by TEXT CHECK (
    accepted_by IS NULL OR (
      length(accepted_by) = 42 AND substr(accepted_by, 1, 2) = '0x'
      AND length(trim(substr(accepted_by, 3), '0123456789abcdef')) = 0
    )
  ),
  accepted_at TEXT CHECK (
    accepted_at IS NULL OR strftime('%Y-%m-%dT%H:%M:%fZ', accepted_at) IS accepted_at
  ),
  revoked_at TEXT CHECK (
    revoked_at IS NULL OR strftime('%Y-%m-%dT%H:%M:%fZ', revoked_at) IS revoked_at
  ),
  CHECK ((accepted_at IS NULL) = (accepted_by IS NULL)),
  -- An invitation is accepted or revoked, never both.
  CHECK (accepted_at IS NULL OR revoked_at IS NULL)
) STRICT;

CREATE INDEX community_invitations_by_community ON community_invitations (community_id, created_at);

-- A decided invitation is kept as it was: only an open one changes, once, and
-- only into accepted or revoked.
CREATE TRIGGER community_invitations_decided_once BEFORE UPDATE ON community_invitations
WHEN OLD.accepted_at IS NOT NULL OR OLD.revoked_at IS NOT NULL
  OR NEW.id IS NOT OLD.id OR NEW.community_id IS NOT OLD.community_id
  OR NEW.community_name IS NOT OLD.community_name OR NEW.token_hash IS NOT OLD.token_hash
  OR NEW.email IS NOT OLD.email OR NEW.created_by IS NOT OLD.created_by
  OR NEW.created_at IS NOT OLD.created_at OR NEW.expires_at IS NOT OLD.expires_at
BEGIN
  SELECT RAISE(ABORT, 'a decided invitation is kept as it was');
END;

-- An owner the house appointed for the time being.
ALTER TABLE team_members ADD COLUMN stand_in INTEGER NOT NULL DEFAULT 0
  CHECK (stand_in IN (0, 1) AND (stand_in = 0 OR owner = 1));

DROP TRIGGER team_members_founded_as_before;

CREATE TABLE team_log_next (
  seq INTEGER NOT NULL PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES team_profiles (account_id),
  at TEXT NOT NULL CHECK (strftime('%Y-%m-%dT%H:%M:%fZ', at) IS at),
  actor TEXT NOT NULL CHECK (
    length(actor) = 42 AND substr(actor, 1, 2) = '0x'
    AND length(trim(substr(actor, 3), '0123456789abcdef')) = 0
  ),
  as_house INTEGER NOT NULL CHECK (as_house IN (0, 1)),
  act TEXT NOT NULL CHECK (act IN (
    'organization-created', 'organization-renamed', 'member-added', 'member-removed',
    'member-left', 'role-given', 'role-taken', 'topup-started', 'house-read',
    'role-created', 'role-edited', 'role-moved', 'role-deleted', 'settings-changed',
    'agent-created', 'agent-enabled', 'agent-disabled', 'agent-state', 'agent-removed',
    'agent-role-given', 'agent-role-taken', 'request-accepted', 'request-declined',
    'ritual-created', 'ritual-cancelled', 'agent-token-created', 'agent-token-renewed',
    'agent-token-revoked', 'invitation-accepted', 'stand-in-appointed'
  )),
  subject TEXT,
  detail TEXT CHECK (detail IS NULL OR json_valid(detail))
) STRICT;

INSERT INTO team_log_next (seq, account_id, at, actor, as_house, act, subject, detail)
SELECT seq, account_id, at, actor, as_house, act, subject, detail FROM team_log;

DROP TABLE team_log;
ALTER TABLE team_log_next RENAME TO team_log;

CREATE INDEX team_log_by_account ON team_log (account_id, seq);

CREATE TRIGGER team_log_kept_on_update BEFORE UPDATE ON team_log
BEGIN
  SELECT RAISE(ABORT, 'the organization''s log is kept');
END;
CREATE TRIGGER team_log_kept_on_delete BEFORE DELETE ON team_log
BEGIN
  SELECT RAISE(ABORT, 'the organization''s log is kept');
END;

CREATE TRIGGER team_members_founded_as_before AFTER INSERT ON team_members
WHEN NEW.owner = 0
 AND NOT EXISTS (SELECT 1 FROM team_roles WHERE account_id = NEW.account_id)
 AND NEW.wallet = (SELECT created_by FROM team_profiles WHERE account_id = NEW.account_id)
BEGIN
  UPDATE team_members SET owner = 1 WHERE account_id = NEW.account_id AND wallet = NEW.wallet;
  INSERT INTO team_roles (account_id, id, name, color, position, hoist, permissions)
  SELECT NEW.account_id, 'role_' || lower(hex(randomblob(8))), t.name, NULL, t.position, t.hoist,
         t.permissions
    FROM (
      SELECT 'Administration' AS name, 3 AS position, 1 AS hoist, '["administrator"]' AS permissions
      UNION ALL SELECT 'Finance', 2, 0, '["manage-balance"]'
      UNION ALL SELECT 'Member', 1, 0, '["enter-worlds","start-stop-worlds","build-in-worlds"]'
      UNION ALL SELECT '@everyone', 0, 0, '["view-balance","top-up"]'
    ) AS t;
  INSERT INTO team_log (account_id, at, actor, as_house, act, subject, detail)
  SELECT NEW.account_id, NEW.added_at, NEW.wallet, 0, 'organization-created', NULL,
         json_object('name', p.name, 'template', 'team')
    FROM team_profiles AS p WHERE p.account_id = NEW.account_id;
END;
