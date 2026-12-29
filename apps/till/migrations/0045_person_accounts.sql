-- Accounts and organizations take a person number (2026-12-28): the nine tables
-- are rebuilt, because SQLite cannot change a CHECK, so that their person columns
-- accept `per_` and 32 hex digits besides a `0x…` address. Three of them change
-- nothing: they hang from the others and are emptied by the rebuild. No column,
-- row, index or trigger changes. Foreign keys are checked at commit, which D1 and
-- the installed copy both allow inside their transaction.

PRAGMA defer_foreign_keys = on;
CREATE TABLE keep_account_wallets AS SELECT * FROM account_wallets;
CREATE TABLE keep_checkouts AS SELECT * FROM checkouts;
CREATE TABLE keep_team_log AS SELECT * FROM team_log;
CREATE TABLE keep_team_agent_roles AS SELECT * FROM team_agent_roles;
CREATE TABLE keep_team_agent_worlds AS SELECT * FROM team_agent_worlds;
CREATE TABLE keep_team_agents AS SELECT * FROM team_agents;
CREATE TABLE keep_team_member_roles AS SELECT * FROM team_member_roles;
CREATE TABLE keep_team_members AS SELECT * FROM team_members;
CREATE TABLE keep_team_profiles AS SELECT * FROM team_profiles;
DROP TABLE account_wallets;
DROP TABLE checkouts;
DROP TABLE team_log;
DROP TABLE team_agent_roles;
DROP TABLE team_agent_worlds;
DROP TABLE team_agents;
DROP TABLE team_member_roles;
DROP TABLE team_members;
DROP TABLE team_profiles;
CREATE TABLE team_profiles (
  account_id TEXT NOT NULL PRIMARY KEY REFERENCES accounts (id),
  name TEXT NOT NULL CHECK (name = trim(name) AND length(name) BETWEEN 1 AND 60),
  created_by TEXT NOT NULL CHECK ((length(created_by) = 42 AND substr(created_by, 1, 2) = '0x')
    OR (length(created_by) = 36 AND substr(created_by, 1, 4) = 'per_' AND length(trim(substr(created_by, 5), '0123456789abcdef')) = 0)),
  created_at TEXT NOT NULL CHECK (strftime('%Y-%m-%dT%H:%M:%fZ', created_at) IS created_at)
, house_access TEXT NOT NULL DEFAULT 'alpha'
  CHECK (house_access IN ('alpha', 'always', 'on-request', 'never')), revision INTEGER NOT NULL DEFAULT 0 CHECK (revision >= 0)) STRICT;
INSERT INTO team_profiles ("account_id", "name", "created_by", "created_at", "house_access", "revision") SELECT "account_id", "name", "created_by", "created_at", "house_access", "revision" FROM keep_team_profiles;
DROP TABLE keep_team_profiles;
CREATE TABLE team_members (
  account_id TEXT NOT NULL REFERENCES team_profiles (account_id),
  wallet TEXT NOT NULL CHECK (
    (length(wallet) = 42 AND substr(wallet, 1, 2) = '0x'
    AND length(trim(substr(wallet, 3), '0123456789abcdef')) = 0)
    OR (length(wallet) = 36 AND substr(wallet, 1, 4) = 'per_' AND length(trim(substr(wallet, 5), '0123456789abcdef')) = 0)
  ),
  role TEXT NOT NULL CHECK (role IN ('admin', 'member')),
  added_by TEXT NOT NULL CHECK ((length(added_by) = 42 AND substr(added_by, 1, 2) = '0x')
    OR (length(added_by) = 36 AND substr(added_by, 1, 4) = 'per_' AND length(trim(substr(added_by, 5), '0123456789abcdef')) = 0)),
  added_at TEXT NOT NULL CHECK (strftime('%Y-%m-%dT%H:%M:%fZ', added_at) IS added_at), owner INTEGER NOT NULL DEFAULT 0 CHECK (owner IN (0, 1)), stand_in INTEGER NOT NULL DEFAULT 0
  CHECK (stand_in IN (0, 1) AND (stand_in = 0 OR owner = 1)),
  PRIMARY KEY (account_id, wallet)
) STRICT;
INSERT INTO team_members ("account_id", "wallet", "role", "added_by", "added_at", "owner", "stand_in") SELECT "account_id", "wallet", "role", "added_by", "added_at", "owner", "stand_in" FROM keep_team_members;
DROP TABLE keep_team_members;
CREATE TABLE team_member_roles (
  account_id TEXT NOT NULL,
  wallet TEXT NOT NULL,
  role_id TEXT NOT NULL,
  PRIMARY KEY (account_id, wallet, role_id),
  FOREIGN KEY (account_id, wallet) REFERENCES team_members (account_id, wallet) ON DELETE CASCADE,
  FOREIGN KEY (account_id, role_id) REFERENCES team_roles (account_id, id) ON DELETE CASCADE
) STRICT;
INSERT INTO team_member_roles ("account_id", "wallet", "role_id") SELECT "account_id", "wallet", "role_id" FROM keep_team_member_roles;
DROP TABLE keep_team_member_roles;
CREATE TABLE team_agents (
  account_id TEXT NOT NULL REFERENCES team_profiles (account_id),
  agent_id TEXT NOT NULL CHECK (
    length(agent_id) BETWEEN 1 AND 32
    AND length(trim(agent_id, 'abcdefghijklmnopqrstuvwxyz0123456789-')) = 0
    AND substr(agent_id, 1, 1) <> '-' AND substr(agent_id, -1, 1) <> '-'
  ),
  name TEXT NOT NULL CHECK (name = trim(name) AND length(name) BETWEEN 1 AND 40),
  auth_kind TEXT NOT NULL DEFAULT 'key' CHECK (auth_kind IN ('key', 'token')),
  public_key TEXT,
  token_hash TEXT,
  token_prefix TEXT,
  token_created_at TEXT,
  responsible_wallet TEXT NOT NULL CHECK (
    (length(responsible_wallet) = 42 AND substr(responsible_wallet, 1, 2) = '0x'
    AND length(trim(substr(responsible_wallet, 3), '0123456789abcdef')) = 0)
    OR (length(responsible_wallet) = 36 AND substr(responsible_wallet, 1, 4) = 'per_' AND length(trim(substr(responsible_wallet, 5), '0123456789abcdef')) = 0)
  ),
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
  state TEXT NOT NULL DEFAULT 'activa' CHECK (state IN ('activa', 'dormida')),
  created_by TEXT NOT NULL CHECK (
    (length(created_by) = 42 AND substr(created_by, 1, 2) = '0x'
    AND length(trim(substr(created_by, 3), '0123456789abcdef')) = 0)
    OR (length(created_by) = 36 AND substr(created_by, 1, 4) = 'per_' AND length(trim(substr(created_by, 5), '0123456789abcdef')) = 0)
  ),
  created_at TEXT NOT NULL CHECK (strftime('%Y-%m-%dT%H:%M:%fZ', created_at) IS created_at),
  updated_at TEXT NOT NULL CHECK (strftime('%Y-%m-%dT%H:%M:%fZ', updated_at) IS updated_at), connected_via TEXT CHECK (
  connected_via IS NULL
  OR connected_via = 'panel'
  OR (
    substr(connected_via, 1, 4) = 'mcp:'
    AND length(connected_via) BETWEEN 5 AND 257
    AND length(trim(substr(connected_via, 5), 'abcdefghijklmnopqrstuvwxyz0123456789.-')) = 0
  )
), hears INTEGER NOT NULL DEFAULT 0 CHECK (hears IN (0, 1)), responsible_house INTEGER NOT NULL DEFAULT 0 CHECK (responsible_house IN (0, 1)), presence_json TEXT CHECK (
  presence_json IS NULL
  OR (json_valid(presence_json) AND json_type(presence_json) = 'object')
), worlds_mode TEXT NOT NULL DEFAULT 'todos'
  CHECK (worlds_mode IN ('todos', 'elegidos')), token_epoch INTEGER NOT NULL DEFAULT 0 CHECK (token_epoch >= 0),
  PRIMARY KEY (account_id, agent_id),
  UNIQUE (account_id, public_key),
  CHECK (
    (
      auth_kind = 'key'
      AND token_hash IS NULL AND token_prefix IS NULL AND token_created_at IS NULL
      AND public_key IS NOT NULL
      AND length(public_key) = 51 AND substr(public_key, 1, 8) = 'ed25519:'
      AND length(trim(
        substr(public_key, 9),
        'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
      )) = 0
    )
    OR (
      auth_kind = 'token'
      AND public_key IS NULL
      AND (
        (token_hash IS NULL AND token_prefix IS NULL AND token_created_at IS NULL)
        OR (
          token_hash IS NOT NULL AND token_prefix IS NOT NULL AND token_created_at IS NOT NULL
          AND length(token_hash) = 64
          AND length(trim(token_hash, '0123456789abcdef')) = 0 -- gitleaks:allow (the hex alphabet, not a key)
          AND length(token_prefix) = 8
          AND length(trim(
            token_prefix,
            'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
          )) = 0
          AND strftime('%Y-%m-%dT%H:%M:%fZ', token_created_at) IS token_created_at
        )
      )
    )
  )
) STRICT;
INSERT INTO team_agents ("account_id", "agent_id", "name", "auth_kind", "public_key", "token_hash", "token_prefix", "token_created_at", "responsible_wallet", "enabled", "state", "created_by", "created_at", "updated_at", "connected_via", "hears", "responsible_house", "presence_json", "worlds_mode", "token_epoch") SELECT "account_id", "agent_id", "name", "auth_kind", "public_key", "token_hash", "token_prefix", "token_created_at", "responsible_wallet", "enabled", "state", "created_by", "created_at", "updated_at", "connected_via", "hears", "responsible_house", "presence_json", "worlds_mode", "token_epoch" FROM keep_team_agents;
DROP TABLE keep_team_agents;
CREATE TABLE team_agent_worlds (
  account_id TEXT NOT NULL,
  agent_id TEXT NOT NULL,
  world_id TEXT NOT NULL CHECK (
    length(world_id) BETWEEN 1 AND 63
    AND length(trim(world_id, 'abcdefghijklmnopqrstuvwxyz0123456789-')) = 0
    AND substr(world_id, 1, 1) <> '-' AND substr(world_id, -1, 1) <> '-'
    AND instr(world_id, '--') = 0
  ),
  PRIMARY KEY (account_id, agent_id, world_id),
  FOREIGN KEY (account_id, agent_id) REFERENCES team_agents (account_id, agent_id) ON DELETE CASCADE
) STRICT, WITHOUT ROWID;
INSERT INTO team_agent_worlds ("account_id", "agent_id", "world_id") SELECT "account_id", "agent_id", "world_id" FROM keep_team_agent_worlds;
DROP TABLE keep_team_agent_worlds;
CREATE TABLE team_agent_roles (
  account_id TEXT NOT NULL,
  agent_id TEXT NOT NULL,
  role_id TEXT NOT NULL,
  PRIMARY KEY (account_id, agent_id, role_id),
  FOREIGN KEY (account_id, agent_id) REFERENCES team_agents (account_id, agent_id) ON DELETE CASCADE,
  FOREIGN KEY (account_id, role_id) REFERENCES team_roles (account_id, id) ON DELETE CASCADE
) STRICT;
INSERT INTO team_agent_roles ("account_id", "agent_id", "role_id") SELECT "account_id", "agent_id", "role_id" FROM keep_team_agent_roles;
DROP TABLE keep_team_agent_roles;
CREATE TABLE "team_log" (
  seq INTEGER NOT NULL PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES team_profiles (account_id),
  at TEXT NOT NULL CHECK (strftime('%Y-%m-%dT%H:%M:%fZ', at) IS at),
  actor TEXT NOT NULL CHECK (
    (length(actor) = 42 AND substr(actor, 1, 2) = '0x'
    AND length(trim(substr(actor, 3), '0123456789abcdef')) = 0)
    OR (length(actor) = 36 AND substr(actor, 1, 4) = 'per_' AND length(trim(substr(actor, 5), '0123456789abcdef')) = 0)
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
INSERT INTO team_log ("seq", "account_id", "at", "actor", "as_house", "act", "subject", "detail") SELECT "seq", "account_id", "at", "actor", "as_house", "act", "subject", "detail" FROM keep_team_log;
DROP TABLE keep_team_log;
CREATE TABLE checkouts (
  id TEXT NOT NULL PRIMARY KEY CHECK (substr(id, 1, 3) = 'cs_' AND length(id) <= 255),
  account_id TEXT NOT NULL REFERENCES accounts (id),
  wallet TEXT NOT NULL CHECK (
    (length(wallet) = 42 AND substr(wallet, 1, 2) = '0x'
    AND length(trim(substr(wallet, 3), '0123456789abcdef')) = 0)
    OR (length(wallet) = 36 AND substr(wallet, 1, 4) = 'per_' AND length(trim(substr(wallet, 5), '0123456789abcdef')) = 0)
  ),
  amount_key TEXT NOT NULL CHECK (amount_key IN ('10', '50', '100')),
  created_at TEXT NOT NULL CHECK (strftime('%Y-%m-%dT%H:%M:%fZ', created_at) IS created_at),
  state TEXT NOT NULL CHECK (state IN ('open', 'paid', 'expired'))
) STRICT;
INSERT INTO checkouts ("id", "account_id", "wallet", "amount_key", "created_at", "state") SELECT "id", "account_id", "wallet", "amount_key", "created_at", "state" FROM keep_checkouts;
DROP TABLE keep_checkouts;
CREATE TABLE account_wallets (
  wallet TEXT NOT NULL PRIMARY KEY CHECK (
    (length(wallet) = 42 AND substr(wallet, 1, 2) = '0x'
    AND length(trim(substr(wallet, 3), '0123456789abcdef')) = 0)
    OR (length(wallet) = 36 AND substr(wallet, 1, 4) = 'per_' AND length(trim(substr(wallet, 5), '0123456789abcdef')) = 0)
  ),
  account_id TEXT NOT NULL UNIQUE REFERENCES accounts (id)
) STRICT;
INSERT INTO account_wallets ("wallet", "account_id") SELECT "wallet", "account_id" FROM keep_account_wallets;
DROP TABLE keep_account_wallets;
CREATE INDEX team_members_by_wallet ON team_members (wallet);
CREATE INDEX checkouts_by_account ON checkouts (account_id, created_at);
CREATE INDEX team_member_roles_by_role ON team_member_roles (account_id, role_id);
CREATE UNIQUE INDEX team_agents_by_token ON team_agents (token_hash) WHERE token_hash IS NOT NULL;
CREATE INDEX team_agent_roles_by_role ON team_agent_roles (account_id, role_id);
CREATE INDEX team_agent_worlds_by_world ON team_agent_worlds (world_id, account_id);
CREATE INDEX team_log_by_account ON team_log (account_id, seq);
CREATE TRIGGER team_profiles_only_teams BEFORE INSERT ON team_profiles
WHEN NOT EXISTS (SELECT 1 FROM accounts WHERE id = NEW.account_id AND kind = 'team')
BEGIN
  SELECT RAISE(ABORT, 'a profile is for a team account');
END;
CREATE TRIGGER checkouts_no_delete BEFORE DELETE ON checkouts
BEGIN
  SELECT RAISE(ABORT, 'checkouts are kept');
END;
CREATE TRIGGER team_member_roles_never_the_base BEFORE INSERT ON team_member_roles
WHEN (SELECT position FROM team_roles WHERE account_id = NEW.account_id AND id = NEW.role_id) = 0
BEGIN
  SELECT RAISE(ABORT, 'everyone holds the base role: nobody is given it');
END;
CREATE TRIGGER team_members_keep_an_owner_on_update AFTER UPDATE OF owner ON team_members
WHEN OLD.owner = 1 AND NOT EXISTS (
  SELECT 1 FROM team_members WHERE account_id = OLD.account_id AND owner = 1
)
BEGIN
  SELECT RAISE(ABORT, 'an organization keeps at least one owner');
END;
CREATE TRIGGER team_agent_roles_never_the_base BEFORE INSERT ON team_agent_roles
WHEN (SELECT position FROM team_roles WHERE account_id = NEW.account_id AND id = NEW.role_id) = 0
BEGIN
  SELECT RAISE(ABORT, 'everyone holds the base role: nobody is given it');
END;
CREATE TRIGGER team_members_keep_an_owner_on_delete AFTER DELETE ON team_members
WHEN OLD.owner = 1 AND NOT EXISTS (
  SELECT 1 FROM team_members WHERE account_id = OLD.account_id AND owner = 1
) AND NOT EXISTS (
  SELECT 1 FROM community_closures
   WHERE account_id = OLD.account_id AND purged_at IS NOT NULL
)
BEGIN
  SELECT RAISE(ABORT, 'an organization keeps at least one owner');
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
CREATE TRIGGER checkouts_only_state_changes BEFORE UPDATE ON checkouts
WHEN NEW.amount_key IS NOT OLD.amount_key OR NEW.created_at IS NOT OLD.created_at
 OR (OLD.state='paid' AND NEW.state<>'paid')
 OR ((NEW.id IS NOT OLD.id OR NEW.account_id IS NOT OLD.account_id OR NEW.wallet IS NOT OLD.wallet)
     AND NOT EXISTS (SELECT 1 FROM personal_erasure_requests WHERE alias IS NOT NULL))
BEGIN SELECT RAISE(ABORT,'a checkout changes only its state, and a paid one stays paid'); END;
CREATE TRIGGER team_log_kept_on_update BEFORE UPDATE ON team_log
WHEN NOT EXISTS (SELECT 1 FROM personal_erasure_requests WHERE alias IS NOT NULL)
BEGIN SELECT RAISE(ABORT,'the organization''s log is kept'); END;
CREATE TRIGGER erase_agent_log BEFORE DELETE ON team_agents
WHEN EXISTS (SELECT 1 FROM personal_erasure_requests
             WHERE alias IS NOT NULL AND wallet=OLD.responsible_wallet)
BEGIN
  UPDATE team_log SET subject=NULL,detail=NULL
    WHERE account_id=OLD.account_id AND subject=OLD.agent_id AND substr(act,1,6)='agent-';
END;
CREATE TRIGGER team_agent_worlds_of_its_organization BEFORE INSERT ON team_agent_worlds
WHEN NOT EXISTS (
  SELECT 1 FROM world_placements WHERE world_id = NEW.world_id AND account_id = NEW.account_id
)
BEGIN
  SELECT RAISE(ABORT, 'an AI lives only in the worlds of its own organization');
END;
