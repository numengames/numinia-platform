-- The community tables take a person number (2026-12-28): twelve tables rebuilt
-- as in 0045, so that their person columns accept `per_` and 32 hex digits
-- besides a `0x…` address. No column, row, index or trigger changes.

PRAGMA defer_foreign_keys = on;
CREATE TABLE keep_wallet_profiles AS SELECT * FROM wallet_profiles;
CREATE TABLE keep_wallet_sign_ins AS SELECT * FROM wallet_sign_ins;
CREATE TABLE keep_wallet_strip_layouts AS SELECT * FROM wallet_strip_layouts;
CREATE TABLE keep_community_follows AS SELECT * FROM community_follows;
CREATE TABLE keep_community_requests AS SELECT * FROM community_requests;
CREATE TABLE keep_community_invitations AS SELECT * FROM community_invitations;
CREATE TABLE keep_community_cards AS SELECT * FROM community_cards;
CREATE TABLE keep_community_logos AS SELECT * FROM community_logos;
CREATE TABLE keep_community_terms AS SELECT * FROM community_terms;
CREATE TABLE keep_community_closures AS SELECT * FROM community_closures;
CREATE TABLE keep_rituals AS SELECT * FROM rituals;
CREATE TABLE keep_ritual_rsvps AS SELECT * FROM ritual_rsvps;
DROP TABLE wallet_profiles;
DROP TABLE wallet_sign_ins;
DROP TABLE wallet_strip_layouts;
DROP TABLE community_follows;
DROP TABLE community_requests;
DROP TABLE community_invitations;
DROP TABLE community_cards;
DROP TABLE community_logos;
DROP TABLE community_terms;
DROP TABLE community_closures;
DROP TABLE rituals;
DROP TABLE ritual_rsvps;
CREATE TABLE "ritual_rsvps" (
  ritual_id TEXT NOT NULL CHECK (
    (
      length(ritual_id) BETWEEN 1 AND 100
      AND length(trim(ritual_id, 'abcdefghijklmnopqrstuvwxyz0123456789-')) = 0
    ) OR (
      length(ritual_id) = 20 AND substr(ritual_id, 1, 4) = 'rit_'
      AND length(trim(substr(ritual_id, 5), '0123456789abcdef')) = 0
    )
  ),
  wallet TEXT NOT NULL CHECK (
    (length(wallet) = 42 AND substr(wallet, 1, 2) = '0x'
    AND length(trim(substr(wallet, 3), '0123456789abcdef')) = 0)
    OR (length(wallet) = 36 AND substr(wallet, 1, 4) = 'per_' AND length(trim(substr(wallet, 5), '0123456789abcdef')) = 0)
  ),
  created_at TEXT NOT NULL CHECK (strftime('%Y-%m-%dT%H:%M:%fZ', created_at) IS created_at),
  PRIMARY KEY (ritual_id, wallet)
) STRICT;
INSERT INTO ritual_rsvps ("ritual_id", "wallet", "created_at") SELECT "ritual_id", "wallet", "created_at" FROM keep_ritual_rsvps;
DROP TABLE keep_ritual_rsvps;
CREATE TABLE rituals (
  id TEXT NOT NULL PRIMARY KEY CHECK (
    length(id) = 20 AND substr(id, 1, 4) = 'rit_'
    AND length(trim(substr(id, 5), '0123456789abcdef')) = 0
  ),
  community_id TEXT NOT NULL CHECK (
    length(community_id) BETWEEN 1 AND 63
    AND length(trim(community_id, 'abcdefghijklmnopqrstuvwxyz0123456789-')) = 0
    AND substr(community_id, 1, 1) <> '-'
  ),
  title TEXT NOT NULL CHECK (title = trim(title) AND length(title) BETWEEN 1 AND 120),
  starts TEXT NOT NULL,
  ends TEXT NOT NULL,
  all_day INTEGER NOT NULL CHECK (all_day IN (0, 1)),
  mode TEXT NOT NULL CHECK (mode IN ('in-person', 'online', 'mixed')),
  where_text TEXT NOT NULL CHECK (
    where_text = trim(where_text) AND length(where_text) BETWEEN 1 AND 200
  ),
  note TEXT CHECK (note IS NULL OR (note = trim(note) AND length(note) BETWEEN 1 AND 600)),
  world_id TEXT CHECK (world_id IS NULL OR length(world_id) BETWEEN 1 AND 100),
  created_by TEXT NOT NULL CHECK (
    (length(created_by) = 42 AND substr(created_by, 1, 2) = '0x'
    AND length(trim(substr(created_by, 3), '0123456789abcdef')) = 0)
    OR (length(created_by) = 36 AND substr(created_by, 1, 4) = 'per_' AND length(trim(substr(created_by, 5), '0123456789abcdef')) = 0)
  ),
  created_at TEXT NOT NULL CHECK (strftime('%Y-%m-%dT%H:%M:%fZ', created_at) IS created_at),
  cancelled_at TEXT CHECK (
    cancelled_at IS NULL OR strftime('%Y-%m-%dT%H:%M:%fZ', cancelled_at) IS cancelled_at
  ),
  CHECK (
    (all_day = 1 AND date(starts) IS starts AND date(ends) IS ends AND ends >= starts)
    OR (
      all_day = 0
      AND strftime('%Y-%m-%dT%H:%M:%fZ', starts) IS starts
      AND strftime('%Y-%m-%dT%H:%M:%fZ', ends) IS ends
      AND ends >= starts
    )
  )
) STRICT;
INSERT INTO rituals ("id", "community_id", "title", "starts", "ends", "all_day", "mode", "where_text", "note", "world_id", "created_by", "created_at", "cancelled_at") SELECT "id", "community_id", "title", "starts", "ends", "all_day", "mode", "where_text", "note", "world_id", "created_by", "created_at", "cancelled_at" FROM keep_rituals;
DROP TABLE keep_rituals;
CREATE TABLE community_closures (
  id TEXT NOT NULL PRIMARY KEY CHECK (
    length(id) = 36 AND substr(id, 1, 4) = 'clo_'
    AND length(trim(substr(id, 5), '0123456789abcdef')) = 0
  ),
  community_id TEXT NOT NULL CHECK (
    length(community_id) BETWEEN 1 AND 63
    AND length(trim(community_id, 'abcdefghijklmnopqrstuvwxyz0123456789-')) = 0
    AND substr(community_id, 1, 1) <> '-'
  ),
  account_id TEXT REFERENCES accounts (id),
  requested_by TEXT NOT NULL CHECK (
    (length(requested_by) = 42 AND substr(requested_by, 1, 2) = '0x'
    AND length(trim(substr(requested_by, 3), '0123456789abcdef')) = 0)
    OR (length(requested_by) = 36 AND substr(requested_by, 1, 4) = 'per_' AND length(trim(substr(requested_by, 5), '0123456789abcdef')) = 0)
  ),
  requested_at TEXT NOT NULL CHECK (
    strftime('%Y-%m-%dT%H:%M:%fZ', requested_at) IS requested_at
  ),
  -- requested_at + TRASH_DAYS: the last moment to restore, exclusive.
  restore_until TEXT NOT NULL CHECK (
    strftime('%Y-%m-%dT%H:%M:%fZ', restore_until) IS restore_until
    AND restore_until > requested_at
  ),
  restored_at TEXT CHECK (
    restored_at IS NULL OR (
      strftime('%Y-%m-%dT%H:%M:%fZ', restored_at) IS restored_at
      AND restored_at >= requested_at
    )
  ),
  restored_by TEXT CHECK (
    restored_by IS NULL OR (
      (length(restored_by) = 42 AND substr(restored_by, 1, 2) = '0x'
      AND length(trim(substr(restored_by, 3), '0123456789abcdef')) = 0)
    OR (length(restored_by) = 36 AND substr(restored_by, 1, 4) = 'per_' AND length(trim(substr(restored_by, 5), '0123456789abcdef')) = 0)
    )
  ),
  purged_at TEXT CHECK (
    purged_at IS NULL OR (
      strftime('%Y-%m-%dT%H:%M:%fZ', purged_at) IS purged_at
      AND purged_at >= restore_until
    )
  ),
  -- purged_at + BOOKS_KEPT_YEARS: set with the purge, never before it.
  books_locked_until TEXT CHECK (
    books_locked_until IS NULL OR (
      strftime('%Y-%m-%dT%H:%M:%fZ', books_locked_until) IS books_locked_until
      AND books_locked_until > purged_at
    )
  ),
  CHECK ((restored_at IS NULL) = (restored_by IS NULL)),
  CHECK ((purged_at IS NULL) = (books_locked_until IS NULL)),
  -- A community restored in time is never purged.
  CHECK (restored_at IS NULL OR purged_at IS NULL)
) STRICT;
INSERT INTO community_closures ("id", "community_id", "account_id", "requested_by", "requested_at", "restore_until", "restored_at", "restored_by", "purged_at", "books_locked_until") SELECT "id", "community_id", "account_id", "requested_by", "requested_at", "restore_until", "restored_at", "restored_by", "purged_at", "books_locked_until" FROM keep_community_closures;
DROP TABLE keep_community_closures;
CREATE TABLE community_terms (
  account_id TEXT NOT NULL REFERENCES accounts (id),
  seq INTEGER NOT NULL CHECK (seq >= 1),
  version TEXT NOT NULL CHECK (length(version) BETWEEN 1 AND 40 AND trim(version) <> ''),
  points TEXT NOT NULL CHECK (
    json_valid(points) AND json_type(points) = 'array'
    AND json_array_length(points) BETWEEN 1 AND 20
  ),
  published_by TEXT NOT NULL CHECK (
    (length(published_by) = 42 AND substr(published_by, 1, 2) = '0x'
    AND length(trim(substr(published_by, 3), '0123456789abcdef')) = 0)
    OR (length(published_by) = 36 AND substr(published_by, 1, 4) = 'per_' AND length(trim(substr(published_by, 5), '0123456789abcdef')) = 0)
  ),
  published_at TEXT NOT NULL CHECK (strftime('%Y-%m-%dT%H:%M:%fZ', published_at) IS published_at),
  PRIMARY KEY (account_id, seq)
) STRICT;
INSERT INTO community_terms ("account_id", "seq", "version", "points", "published_by", "published_at") SELECT "account_id", "seq", "version", "points", "published_by", "published_at" FROM keep_community_terms;
DROP TABLE keep_community_terms;
CREATE TABLE community_logos (
  community_id TEXT NOT NULL CHECK (
    length(community_id) BETWEEN 1 AND 63
    AND length(trim(community_id, 'abcdefghijklmnopqrstuvwxyz0123456789-')) = 0
    AND substr(community_id, 1, 1) <> '-' AND substr(community_id, -1, 1) <> '-'
    AND instr(community_id, '--') = 0
  ),
  key TEXT NOT NULL CHECK (
    length(key) = 32 AND length(trim(key, '0123456789abcdef')) = 0
  ),
  content_type TEXT NOT NULL CHECK (content_type IN ('image/png', 'image/jpeg', 'image/webp')),
  size_bytes INTEGER NOT NULL CHECK (size_bytes BETWEEN 1 AND 204800),
  data TEXT NOT NULL CHECK (length(data) BETWEEN 4 AND 273068),
  uploaded_by TEXT NOT NULL CHECK (
    (length(uploaded_by) = 42 AND substr(uploaded_by, 1, 2) = '0x'
    AND length(trim(substr(uploaded_by, 3), '0123456789abcdef')) = 0)
    OR (length(uploaded_by) = 36 AND substr(uploaded_by, 1, 4) = 'per_' AND length(trim(substr(uploaded_by, 5), '0123456789abcdef')) = 0)
  ),
  uploaded_at TEXT NOT NULL CHECK (strftime('%Y-%m-%dT%H:%M:%fZ', uploaded_at) IS uploaded_at),
  PRIMARY KEY (community_id, key)
) STRICT;
INSERT INTO community_logos ("community_id", "key", "content_type", "size_bytes", "data", "uploaded_by", "uploaded_at") SELECT "community_id", "key", "content_type", "size_bytes", "data", "uploaded_by", "uploaded_at" FROM keep_community_logos;
DROP TABLE keep_community_logos;
CREATE TABLE community_cards (
  community_id TEXT NOT NULL PRIMARY KEY CHECK (
    length(community_id) BETWEEN 1 AND 63
    AND length(trim(community_id, 'abcdefghijklmnopqrstuvwxyz0123456789-')) = 0
    AND substr(community_id, 1, 1) <> '-' AND substr(community_id, -1, 1) <> '-'
    AND instr(community_id, '--') = 0
  ),
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 80 AND trim(name) = name),
  kind_es TEXT NOT NULL CHECK (length(kind_es) BETWEEN 1 AND 120 AND trim(kind_es) = kind_es),
  kind_en TEXT NOT NULL CHECK (length(kind_en) BETWEEN 1 AND 120 AND trim(kind_en) = kind_en),
  summary_es TEXT NOT NULL CHECK (
    length(summary_es) BETWEEN 1 AND 1200 AND trim(summary_es) = summary_es
  ),
  summary_en TEXT NOT NULL CHECK (
    length(summary_en) BETWEEN 1 AND 1200 AND trim(summary_en) = summary_en
  ),
  places TEXT NOT NULL CHECK (
    json_valid(places) AND json_type(places) = 'array'
    AND json_array_length(places) BETWEEN 1 AND 8
  ),
  links TEXT NOT NULL CHECK (
    json_valid(links) AND json_type(links) = 'array' AND json_array_length(links) <= 8
  ),
  published INTEGER NOT NULL CHECK (published IN (0, 1)),
  edited_by TEXT NOT NULL CHECK (
    (length(edited_by) = 42 AND substr(edited_by, 1, 2) = '0x'
    AND length(trim(substr(edited_by, 3), '0123456789abcdef')) = 0)
    OR (length(edited_by) = 36 AND substr(edited_by, 1, 4) = 'per_' AND length(trim(substr(edited_by, 5), '0123456789abcdef')) = 0)
  ),
  edited_at TEXT NOT NULL CHECK (strftime('%Y-%m-%dT%H:%M:%fZ', edited_at) IS edited_at)
, does_es TEXT CHECK (
  does_es IS NULL OR (length(does_es) BETWEEN 1 AND 160 AND trim(does_es) = does_es)
), does_en TEXT CHECK (
  does_en IS NULL OR (length(does_en) BETWEEN 1 AND 160 AND trim(does_en) = does_en)
), logo TEXT CHECK (
  logo IS NULL OR (
    length(logo) = 32 AND length(trim(logo, '0123456789abcdef')) = 0
  )
), account_id TEXT CHECK (
  account_id IS NULL OR (length(account_id) BETWEEN 1 AND 64)
), created_at TEXT CHECK (
  created_at IS NULL OR strftime('%Y-%m-%dT%H:%M:%fZ', created_at) IS created_at
)) STRICT;
INSERT INTO community_cards ("community_id", "name", "kind_es", "kind_en", "summary_es", "summary_en", "places", "links", "published", "edited_by", "edited_at", "does_es", "does_en", "logo", "account_id", "created_at") SELECT "community_id", "name", "kind_es", "kind_en", "summary_es", "summary_en", "places", "links", "published", "edited_by", "edited_at", "does_es", "does_en", "logo", "account_id", "created_at" FROM keep_community_cards;
DROP TABLE keep_community_cards;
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
    (length(created_by) = 42 AND substr(created_by, 1, 2) = '0x'
    AND length(trim(substr(created_by, 3), '0123456789abcdef')) = 0)
    OR (length(created_by) = 36 AND substr(created_by, 1, 4) = 'per_' AND length(trim(substr(created_by, 5), '0123456789abcdef')) = 0)
  ),
  created_at TEXT NOT NULL CHECK (strftime('%Y-%m-%dT%H:%M:%fZ', created_at) IS created_at),
  expires_at TEXT NOT NULL CHECK (
    strftime('%Y-%m-%dT%H:%M:%fZ', expires_at) IS expires_at AND expires_at > created_at
  ),
  accepted_by TEXT CHECK (
    accepted_by IS NULL OR (
      (length(accepted_by) = 42 AND substr(accepted_by, 1, 2) = '0x'
      AND length(trim(substr(accepted_by, 3), '0123456789abcdef')) = 0)
    OR (length(accepted_by) = 36 AND substr(accepted_by, 1, 4) = 'per_' AND length(trim(substr(accepted_by, 5), '0123456789abcdef')) = 0)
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
INSERT INTO community_invitations ("id", "community_id", "community_name", "account_id", "token_hash", "email", "created_by", "created_at", "expires_at", "accepted_by", "accepted_at", "revoked_at") SELECT "id", "community_id", "community_name", "account_id", "token_hash", "email", "created_by", "created_at", "expires_at", "accepted_by", "accepted_at", "revoked_at" FROM keep_community_invitations;
DROP TABLE keep_community_invitations;
CREATE TABLE community_requests (
  id TEXT NOT NULL PRIMARY KEY CHECK (
    length(id) = 36 AND substr(id, 1, 4) = 'req_'
    AND length(trim(substr(id, 5), '0123456789abcdef')) = 0
  ),
  community_id TEXT NOT NULL CHECK (
    length(community_id) BETWEEN 1 AND 63
    AND length(trim(community_id, 'abcdefghijklmnopqrstuvwxyz0123456789-')) = 0
    AND substr(community_id, 1, 1) <> '-'
  ),
  wallet TEXT NOT NULL CHECK (
    (length(wallet) = 42 AND substr(wallet, 1, 2) = '0x'
    AND length(trim(substr(wallet, 3), '0123456789abcdef')) = 0)
    OR (length(wallet) = 36 AND substr(wallet, 1, 4) = 'per_' AND length(trim(substr(wallet, 5), '0123456789abcdef')) = 0)
  ),
  kind TEXT NOT NULL CHECK (kind IN ('claim', 'join')),
  note TEXT CHECK (note IS NULL OR (note = trim(note) AND length(note) BETWEEN 1 AND 280)),
  state TEXT NOT NULL DEFAULT 'open' CHECK (state IN ('open', 'accepted', 'declined')),
  created_at TEXT NOT NULL CHECK (strftime('%Y-%m-%dT%H:%M:%fZ', created_at) IS created_at),
  decided_at TEXT CHECK (
    (decided_at IS NULL) = (state = 'open')
    AND (decided_at IS NULL OR strftime('%Y-%m-%dT%H:%M:%fZ', decided_at) IS decided_at)
  ),
  decided_by TEXT CHECK (
    (decided_by IS NULL) = (state = 'open')
    AND (decided_by IS NULL OR (
      (length(decided_by) = 42 AND substr(decided_by, 1, 2) = '0x'
      AND length(trim(substr(decided_by, 3), '0123456789abcdef')) = 0)
    OR (length(decided_by) = 36 AND substr(decided_by, 1, 4) = 'per_' AND length(trim(substr(decided_by, 5), '0123456789abcdef')) = 0)
    ))
  )
) STRICT;
INSERT INTO community_requests ("id", "community_id", "wallet", "kind", "note", "state", "created_at", "decided_at", "decided_by") SELECT "id", "community_id", "wallet", "kind", "note", "state", "created_at", "decided_at", "decided_by" FROM keep_community_requests;
DROP TABLE keep_community_requests;
CREATE TABLE community_follows (
  community_id TEXT NOT NULL CHECK (
    length(community_id) BETWEEN 1 AND 63
    AND length(trim(community_id, 'abcdefghijklmnopqrstuvwxyz0123456789-')) = 0
    AND substr(community_id, 1, 1) <> '-'
  ),
  wallet TEXT NOT NULL CHECK (
    (length(wallet) = 42 AND substr(wallet, 1, 2) = '0x'
    AND length(trim(substr(wallet, 3), '0123456789abcdef')) = 0)
    OR (length(wallet) = 36 AND substr(wallet, 1, 4) = 'per_' AND length(trim(substr(wallet, 5), '0123456789abcdef')) = 0)
  ),
  created_at TEXT NOT NULL CHECK (strftime('%Y-%m-%dT%H:%M:%fZ', created_at) IS created_at),
  PRIMARY KEY (community_id, wallet)
) STRICT;
INSERT INTO community_follows ("community_id", "wallet", "created_at") SELECT "community_id", "wallet", "created_at" FROM keep_community_follows;
DROP TABLE keep_community_follows;
CREATE TABLE wallet_strip_layouts (
  wallet TEXT NOT NULL PRIMARY KEY CHECK (
    (length(wallet) = 42 AND substr(wallet, 1, 2) = '0x'
    AND length(trim(substr(wallet, 3), '0123456789abcdef')) = 0)
    OR (length(wallet) = 36 AND substr(wallet, 1, 4) = 'per_' AND length(trim(substr(wallet, 5), '0123456789abcdef')) = 0)
  ),
  layout TEXT NOT NULL CHECK (json_valid(layout) AND json_type(layout) = 'array'),
  updated_at TEXT NOT NULL CHECK (strftime('%Y-%m-%dT%H:%M:%fZ', updated_at) IS updated_at)
) STRICT;
INSERT INTO wallet_strip_layouts ("wallet", "layout", "updated_at") SELECT "wallet", "layout", "updated_at" FROM keep_wallet_strip_layouts;
DROP TABLE keep_wallet_strip_layouts;
CREATE TABLE wallet_sign_ins (
  wallet TEXT NOT NULL PRIMARY KEY CHECK (
    (length(wallet) = 42 AND substr(wallet, 1, 2) = '0x'
    AND length(trim(substr(wallet, 3), '0123456789abcdef')) = 0)
    OR (length(wallet) = 36 AND substr(wallet, 1, 4) = 'per_' AND length(trim(substr(wallet, 5), '0123456789abcdef')) = 0)
  ),
  first_seen_at TEXT NOT NULL CHECK (strftime('%Y-%m-%dT%H:%M:%fZ', first_seen_at) IS first_seen_at),
  last_seen_at TEXT NOT NULL CHECK (strftime('%Y-%m-%dT%H:%M:%fZ', last_seen_at) IS last_seen_at),
  CHECK (last_seen_at >= first_seen_at)
) STRICT;
INSERT INTO wallet_sign_ins ("wallet", "first_seen_at", "last_seen_at") SELECT "wallet", "first_seen_at", "last_seen_at" FROM keep_wallet_sign_ins;
DROP TABLE keep_wallet_sign_ins;
CREATE TABLE wallet_profiles (
  wallet TEXT NOT NULL PRIMARY KEY CHECK (
    (length(wallet) = 42 AND substr(wallet, 1, 2) = '0x'
    AND length(trim(substr(wallet, 3), '0123456789abcdef')) = 0)
    OR (length(wallet) = 36 AND substr(wallet, 1, 4) = 'per_' AND length(trim(substr(wallet, 5), '0123456789abcdef')) = 0)
  ),
  name TEXT NOT NULL CHECK (
    name = trim(name) AND length(name) BETWEEN 1 AND 60
    -- C0: U+0000 to U+001F.
    AND instr(name, char(0)) + instr(name, char(1)) + instr(name, char(2))
      + instr(name, char(3)) + instr(name, char(4)) + instr(name, char(5))
      + instr(name, char(6)) + instr(name, char(7)) + instr(name, char(8))
      + instr(name, char(9)) + instr(name, char(10)) + instr(name, char(11))
      + instr(name, char(12)) + instr(name, char(13)) + instr(name, char(14))
      + instr(name, char(15)) + instr(name, char(16)) + instr(name, char(17))
      + instr(name, char(18)) + instr(name, char(19)) + instr(name, char(20))
      + instr(name, char(21)) + instr(name, char(22)) + instr(name, char(23))
      + instr(name, char(24)) + instr(name, char(25)) + instr(name, char(26))
      + instr(name, char(27)) + instr(name, char(28)) + instr(name, char(29))
      + instr(name, char(30)) + instr(name, char(31)) = 0
    -- DEL and C1: U+007F to U+009F.
    AND instr(name, char(127)) + instr(name, char(128)) + instr(name, char(129))
      + instr(name, char(130)) + instr(name, char(131)) + instr(name, char(132))
      + instr(name, char(133)) + instr(name, char(134)) + instr(name, char(135))
      + instr(name, char(136)) + instr(name, char(137)) + instr(name, char(138))
      + instr(name, char(139)) + instr(name, char(140)) + instr(name, char(141))
      + instr(name, char(142)) + instr(name, char(143)) + instr(name, char(144))
      + instr(name, char(145)) + instr(name, char(146)) + instr(name, char(147))
      + instr(name, char(148)) + instr(name, char(149)) + instr(name, char(150))
      + instr(name, char(151)) + instr(name, char(152)) + instr(name, char(153))
      + instr(name, char(154)) + instr(name, char(155)) + instr(name, char(156))
      + instr(name, char(157)) + instr(name, char(158)) + instr(name, char(159)) = 0
    -- The direction embeddings and overrides (U+202A to U+202E) and isolates
    -- (U+2066 to U+2069), which can make a name read as another.
    AND instr(name, char(8234)) + instr(name, char(8235)) + instr(name, char(8236))
      + instr(name, char(8237)) + instr(name, char(8238)) + instr(name, char(8294))
      + instr(name, char(8295)) + instr(name, char(8296)) + instr(name, char(8297)) = 0
  ),
  -- An asset id as the Bazar writes them (`avatar-arla-mncdhz3l`,
  -- `ndg-<uuid>`): lowercase letters, digits and hyphens, not starting with a
  -- hyphen, 64 at most. Null: the person chose no avatar.
  avatar TEXT CHECK (
    avatar IS NULL OR (
      length(avatar) BETWEEN 1 AND 64 AND substr(avatar, 1, 1) <> '-'
      AND length(trim(avatar, '0123456789abcdefghijklmnopqrstuvwxyz-')) = 0
    )
  ),
  updated_at TEXT NOT NULL CHECK (strftime('%Y-%m-%dT%H:%M:%fZ', updated_at) IS updated_at)
) STRICT;
INSERT INTO wallet_profiles ("wallet", "name", "avatar", "updated_at") SELECT "wallet", "name", "avatar", "updated_at" FROM keep_wallet_profiles;
DROP TABLE keep_wallet_profiles;
CREATE INDEX wallet_sign_ins_by_last_seen ON wallet_sign_ins (last_seen_at);
CREATE UNIQUE INDEX community_requests_one_open
  ON community_requests (community_id, wallet, kind) WHERE state = 'open';
CREATE INDEX community_requests_by_wallet ON community_requests (wallet, created_at);
CREATE INDEX community_requests_open_by_time
  ON community_requests (created_at) WHERE state = 'open';
CREATE INDEX community_follows_by_wallet ON community_follows (wallet);
CREATE INDEX rituals_by_community ON rituals (community_id, starts);
CREATE INDEX rituals_open_by_start ON rituals (starts) WHERE cancelled_at IS NULL;
CREATE INDEX ritual_rsvps_by_wallet ON ritual_rsvps (wallet);
CREATE UNIQUE INDEX community_terms_version ON community_terms (account_id, lower(version));
CREATE UNIQUE INDEX community_closures_one_live ON community_closures (community_id)
  WHERE restored_at IS NULL;
CREATE INDEX community_closures_by_account ON community_closures (account_id)
  WHERE account_id IS NOT NULL;
CREATE INDEX community_invitations_by_community ON community_invitations (community_id, created_at);
CREATE TRIGGER community_closures_kept_on_delete BEFORE DELETE ON community_closures
BEGIN
  SELECT RAISE(ABORT, 'a closure is kept');
END;
CREATE TRIGGER community_terms_kept_on_delete BEFORE DELETE ON community_terms
WHEN NOT EXISTS (
  SELECT 1 FROM community_closures
   WHERE account_id = OLD.account_id AND purged_at IS NOT NULL
)
BEGIN
  SELECT RAISE(ABORT, 'a published version of the terms is kept');
END;
CREATE TRIGGER community_invitations_decided_once BEFORE UPDATE ON community_invitations
WHEN OLD.accepted_at IS NOT NULL OR OLD.revoked_at IS NOT NULL
  OR NEW.id IS NOT OLD.id OR NEW.community_id IS NOT OLD.community_id
  OR NEW.community_name IS NOT OLD.community_name OR NEW.token_hash IS NOT OLD.token_hash
  OR NEW.email IS NOT OLD.email OR NEW.created_by IS NOT OLD.created_by
  OR NEW.created_at IS NOT OLD.created_at OR NEW.expires_at IS NOT OLD.expires_at
BEGIN
  SELECT RAISE(ABORT, 'a decided invitation is kept as it was');
END;
CREATE TRIGGER community_requests_decided_once BEFORE UPDATE ON community_requests
WHEN OLD.state<>'open' AND NOT EXISTS (SELECT 1 FROM personal_erasure_requests WHERE alias IS NOT NULL)
BEGIN SELECT RAISE(ABORT,'a decided request is kept'); END;
CREATE TRIGGER community_terms_kept_on_update BEFORE UPDATE ON community_terms
WHEN NOT EXISTS (SELECT 1 FROM personal_erasure_requests WHERE alias IS NOT NULL)
BEGIN SELECT RAISE(ABORT,'a published version of the terms is kept'); END;
CREATE TRIGGER community_closures_only_forward BEFORE UPDATE ON community_closures
WHEN (NEW.id IS NOT OLD.id OR NEW.community_id IS NOT OLD.community_id
 OR NEW.account_id IS NOT OLD.account_id OR NEW.requested_by IS NOT OLD.requested_by
 OR NEW.requested_at IS NOT OLD.requested_at OR NEW.restore_until IS NOT OLD.restore_until
 OR OLD.restored_at IS NOT NULL OR OLD.purged_at IS NOT NULL
 OR (NEW.restored_at IS NOT NULL AND NEW.restored_at>=OLD.restore_until))
 AND NOT EXISTS (SELECT 1 FROM personal_erasure_requests WHERE alias IS NOT NULL)
BEGIN SELECT RAISE(ABORT,'a closure only moves forward: restored in time, or purged once'); END;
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
CREATE TRIGGER rituals_cancelled_once BEFORE UPDATE ON rituals
WHEN (OLD.cancelled_at IS NOT NULL OR NEW.id<>OLD.id OR NEW.community_id<>OLD.community_id
 OR NEW.mode<>OLD.mode OR NEW.where_text<>OLD.where_text OR NEW.note IS NOT OLD.note
 OR NEW.world_id IS NOT OLD.world_id OR NEW.created_by<>OLD.created_by OR NEW.created_at<>OLD.created_at
 OR (NEW.cancelled_at IS NOT NULL AND (NEW.title<>OLD.title OR NEW.starts<>OLD.starts
     OR NEW.ends<>OLD.ends OR NEW.all_day<>OLD.all_day)))
 AND NOT EXISTS (SELECT 1 FROM personal_erasure_requests WHERE alias IS NOT NULL)
BEGIN SELECT RAISE(ABORT,'only an open encounter can be rescheduled or cancelled'); END;
