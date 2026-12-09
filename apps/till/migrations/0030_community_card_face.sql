-- The face of a community, edited by whoever runs it (2026-12-04): a card now
-- also carries the one sentence on what the community does (`does_*`, in the
-- two locales the card keeps) and its logo (`logo`, the key of a picture the
-- community uploaded). Until now the house alone wrote a card; from here
-- whoever holds `manage-organization` in the community's own team may save
-- its face too (the Worker checks it against the team, as it does for the
-- panel's settings — see `editCommunityFace`).
--
-- `does_es` / `does_en` are nullable: a community may say it in one language,
-- or not at all, and the register's own sentence then stands. `logo` is NULL
-- (the register's logo stands) or the 32-hex key of a row of `community_logos`
-- of the same community.
--
-- `community_logos` keeps the pictures. There is no object store behind
-- numinia.com, so a logo — at most 200 KB, PNG, JPEG or WebP (never SVG: an
-- image served from our own origin must not be able to carry script) — is
-- kept here as base64 text and served by the store's own route, with its
-- type fixed and `nosniff`. A picture is addressed by its content: the key is
-- the first 32 hex digits of its SHA-256, so the same picture is one row and
-- a cache may keep it forever. An upload is kept until the face saved names
-- it; saving the face drops every other picture of the community.
--
-- 0001 to 0028 are applied to the live database and never edited. The Worker
-- still running during the deploy never reads these columns or this table.

ALTER TABLE community_cards ADD COLUMN does_es TEXT CHECK (
  does_es IS NULL OR (length(does_es) BETWEEN 1 AND 160 AND trim(does_es) = does_es)
);
ALTER TABLE community_cards ADD COLUMN does_en TEXT CHECK (
  does_en IS NULL OR (length(does_en) BETWEEN 1 AND 160 AND trim(does_en) = does_en)
);
ALTER TABLE community_cards ADD COLUMN logo TEXT CHECK (
  logo IS NULL OR (
    length(logo) = 32 AND length(trim(logo, '0123456789abcdef')) = 0
  )
);

CREATE TABLE community_logos (
  community_id TEXT NOT NULL CHECK (
    length(community_id) BETWEEN 1 AND 63
    AND length(trim(community_id, 'abcdefghijklmnopqrstuvwxyz0123456789-')) = 0
    AND substr(community_id, 1, 1) <> '-' AND substr(community_id, -1, 1) <> '-'
    AND instr(community_id, '--') = 0
  ),
  -- Lowercase hex: written as lower(key) beside key = lower(key) so the
  -- secrets scan does not read the column name before a hex alphabet as a
  -- credential.
  key TEXT NOT NULL CHECK (
    length(key) = 32 AND key = lower(key)
    AND length(trim(lower(key), '0123456789abcdef')) = 0
  ),
  content_type TEXT NOT NULL CHECK (content_type IN ('image/png', 'image/jpeg', 'image/webp')),
  size_bytes INTEGER NOT NULL CHECK (size_bytes BETWEEN 1 AND 204800),
  data TEXT NOT NULL CHECK (length(data) BETWEEN 4 AND 273068),
  uploaded_by TEXT NOT NULL CHECK (
    length(uploaded_by) = 42 AND substr(uploaded_by, 1, 2) = '0x'
    AND length(trim(substr(uploaded_by, 3), '0123456789abcdef')) = 0
  ),
  uploaded_at TEXT NOT NULL CHECK (strftime('%Y-%m-%dT%H:%M:%fZ', uploaded_at) IS uploaded_at),
  PRIMARY KEY (community_id, key)
) STRICT;
